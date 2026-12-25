// The document: what a person edits. It runs in a worker or in the page, and knows neither of them.
import { getEdgeId, type Edge, type Node } from '@wireloom/kernel';
import { Columns, DELETED, LABEL, Range, SELECTED, type Block, type Patch } from './columns';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type Command =
  /** A document as JSON, in UTF-8. */
  | { readonly do: 'load'; readonly text: Uint8Array<ArrayBuffer> }
  /** `edges` with `all` as well. Without `add` everything else is deselected. */
  | { readonly do: 'select'; readonly nodes: Uint32Array | 'all'; readonly edges?: Uint32Array; readonly add?: boolean }
  | { readonly do: 'select-in'; readonly box: Box; readonly add?: boolean }
  /** The selected nodes. */
  | { readonly do: 'move'; readonly x: number; readonly y: number }
  | { readonly do: 'connect'; readonly source: number; readonly target: number }
  /** A node, and an edge to it. */
  | { readonly do: 'add'; readonly box: Box; readonly label: string; readonly from?: number }
  /** What is selected, or one node; with the edges of the nodes. */
  | { readonly do: 'delete'; readonly node?: number }
  | { readonly do: 'undo' | 'redo' }
  /** The nodes as the application knows them, with their data. */
  | { readonly do: 'details'; readonly nodes: Uint32Array }
  /** The first nodes with a text in their label. */
  | { readonly do: 'find'; readonly text: string; readonly limit: number }
  | { readonly do: 'save' };

export interface Answer {
  readonly patch: Patch;
  /** From `details` and `find`. */
  readonly nodes?: readonly { readonly index: number; readonly node: Node }[];
  /** From `save`. */
  readonly text?: Uint8Array<ArrayBuffer>;
  /** Milliseconds in the document. */
  readonly time: number;
}

type Step =
  | { readonly nodes: Uint32Array; readonly x: number; readonly y: number }
  /** Nodes and edges that come or go. A deleted one keeps its place, so that no index changes. */
  | { readonly nodes: Uint32Array; readonly edges: Uint32Array; readonly deletes: boolean };

export class XlDocument {
  private readonly columns = new Columns();
  /** What has no column. Positions in here are old, `details()` writes the new ones. */
  private nodes: Node[] = [];
  private edges: Edge[] = [];
  private done: Step[] = [];
  private undone: Step[] = [];
  private selectedNodes = 0;
  private selectedEdges = 0;

  private readonly changed = {
    places: new Range(),
    nodeFlags: new Range(),
    labels: new Range(),
    ends: new Range(),
    edgeFlags: new Range(),
  };

  execute(command: Command): Answer {
    const from = performance.now();
    const result = this.run(command) ?? {};
    const patch = this.takePatch();
    return { ...result, patch, time: performance.now() - from };
  }

  private run(command: Command): Pick<Answer, 'nodes' | 'text'> | void {
    switch (command.do) {
      case 'load':
        this.load(command.text);
        return;
      case 'select':
        this.select(command);
        return;
      case 'select-in':
        this.select({ nodes: this.nodesIn(command.box), add: command.add ?? false });
        return;
      case 'move':
        this.apply({ nodes: this.withFlag(SELECTED), x: command.x, y: command.y });
        return;
      case 'connect':
        this.connect(command.source, command.target);
        return;
      case 'add':
        this.add(command);
        return;
      case 'delete':
        this.delete(command.node);
        return;
      case 'undo':
      case 'redo':
        this.travel(command.do);
        return;
      case 'details':
        return { nodes: Array.from(command.nodes, (index) => ({ index, node: this.detail(index) })) };
      case 'find':
        return { nodes: this.find(command.text, command.limit) };
      case 'save':
        return { text: this.save() };
    }
  }

  private load(text: Uint8Array): void {
    const document = JSON.parse(new TextDecoder().decode(text)) as { nodes: Node[]; edges: Edge[] };
    this.nodes = document.nodes;
    this.edges = document.edges;
    const { columns } = this;
    columns.reserve(this.nodes.length, this.edges.length);
    const indices = new Map<string, number>();
    this.nodes.forEach((node, index) => {
      indices.set(node.id, index);
      this.write(index, node);
    });
    this.edges.forEach(({ source, target }, index) => {
      const [from, to] = [indices.get(source), indices.get(target)];
      // An edge without its nodes is kept and never drawn.
      if (from === undefined || to === undefined) columns.edgeFlags[index] = DELETED;
      else columns.ends.set([from, to], index * 2);
    });
    columns.nodeCount = this.nodes.length;
    columns.edgeCount = this.edges.length;
    this.changed.ends.add(0, this.edges.length);
    this.changed.edgeFlags.add(0, this.edges.length);
  }

  private write(index: number, { position, width = 150, height = 40, data }: Node): void {
    const { columns, changed } = this;
    columns.places.set([position.x, position.y, width, height], index * 4);
    columns.nodeFlags[index] = 0;
    const label = typeof data['label'] === 'string' ? data['label'] : '';
    for (let at = 0; at < LABEL; at++) {
      const code = at < label.length ? label.charCodeAt(at) : 0;
      columns.labels[index * LABEL + at] = code < 127 ? code : 63;
    }
    changed.places.add(index);
    changed.nodeFlags.add(index);
    changed.labels.add(index);
  }

  private select({
    nodes,
    edges,
    add,
  }: {
    nodes: Uint32Array | 'all';
    edges?: Uint32Array | undefined;
    add?: boolean;
  }): void {
    const { nodeFlags, edgeFlags, nodeCount, edgeCount } = this.columns;
    if (nodes === 'all') {
      this.selectedNodes = this.mark(nodeFlags, nodeCount, this.changed.nodeFlags);
      this.selectedEdges = this.mark(edgeFlags, edgeCount, this.changed.edgeFlags);
      return;
    }
    if (!add) {
      if (this.selectedNodes) this.unmark(nodeFlags, nodeCount, this.changed.nodeFlags);
      if (this.selectedEdges) this.unmark(edgeFlags, edgeCount, this.changed.edgeFlags);
      this.selectedNodes = 0;
      this.selectedEdges = 0;
    }
    for (const index of nodes) {
      if (this.flag(nodeFlags, index)) this.selectedNodes++;
      this.changed.nodeFlags.add(index);
    }
    for (const index of edges ?? []) {
      if (this.flag(edgeFlags, index)) this.selectedEdges++;
      this.changed.edgeFlags.add(index);
    }
  }

  private flag(flags: Uint8Array, index: number): boolean {
    const before = flags[index] ?? DELETED;
    if (before & (DELETED | SELECTED)) return false;
    flags[index] = before | SELECTED;
    return true;
  }

  private mark(flags: Uint8Array, count: number, range: Range): number {
    let marked = 0;
    for (let index = 0; index < count; index++) {
      if (flags[index] === DELETED) continue;
      flags[index] = SELECTED;
      marked++;
    }
    range.add(0, count);
    return marked;
  }

  private unmark(flags: Uint8Array, count: number, range: Range): void {
    for (let index = 0; index < count; index++) {
      const value = flags[index] ?? 0;
      if (!(value & SELECTED)) continue;
      flags[index] = value & ~SELECTED;
      range.add(index);
    }
  }

  private withFlag(flag: number): Uint32Array {
    const { nodeFlags, nodeCount } = this.columns;
    const found = new Uint32Array(this.selectedNodes);
    let size = 0;
    for (let index = 0; index < nodeCount; index++) if ((nodeFlags[index] ?? 0) & flag) found[size++] = index;
    return found.subarray(0, size);
  }

  private nodesIn({ x, y, width, height }: Box): Uint32Array {
    const { places, nodeFlags, nodeCount } = this.columns;
    const found: number[] = [];
    for (let index = 0, at = 0; index < nodeCount; index++, at += 4) {
      const left = places[at] ?? 0;
      const top = places[at + 1] ?? 0;
      if (left < x || top < y || (nodeFlags[index] ?? 0) & DELETED) continue;
      if (left + (places[at + 2] ?? 0) <= x + width && top + (places[at + 3] ?? 0) <= y + height) found.push(index);
    }
    return Uint32Array.from(found);
  }

  private connect(source: number, target: number): void {
    const [from, to] = [this.nodes[source], this.nodes[target]];
    if (!from || !to) return;
    const ends = { source: from.id, target: to.id, sourceHandle: null, targetHandle: null };
    this.apply({ nodes: new Uint32Array(), edges: Uint32Array.of(this.newEdge(source, target, ends)), deletes: false });
  }

  private newEdge(source: number, target: number, ends: Parameters<typeof getEdgeId>[0]): number {
    const { columns, changed } = this;
    const index = columns.edgeCount++;
    columns.reserve(0, index + 1);
    this.edges[index] = { id: getEdgeId(ends), source: ends.source, target: ends.target };
    columns.ends.set([source, target], index * 2);
    columns.edgeFlags[index] = DELETED;
    changed.ends.add(index);
    return index;
  }

  private add({ box, label, from }: Extract<Command, { do: 'add' }>): void {
    const { columns } = this;
    const index = columns.nodeCount++;
    columns.reserve(index + 1, 0);
    const { x, y, width, height } = box;
    const node = { id: `new-${String(index)}`, type: 'plain', position: { x, y }, width, height, data: { label } };
    this.nodes[index] = node;
    this.write(index, node);
    columns.nodeFlags[index] = DELETED;
    const source = from === undefined ? undefined : this.nodes[from];
    const edges = source
      ? [this.newEdge(from ?? 0, index, { source: source.id, target: node.id, sourceHandle: null, targetHandle: null })]
      : [];
    this.apply({ nodes: Uint32Array.of(index), edges: Uint32Array.from(edges), deletes: false });
  }

  private delete(node?: number): void {
    const { ends, edgeFlags, edgeCount, nodeFlags } = this.columns;
    const nodes = node === undefined ? this.withFlag(SELECTED) : Uint32Array.of(node);
    // The edges at a node have no list. Looking at all of them once takes less than a millisecond.
    const goes = new Uint8Array(nodeFlags.length);
    for (const index of nodes) goes[index] = 1;
    const edges: number[] = [];
    for (let index = 0; index < edgeCount; index++) {
      const flags = edgeFlags[index] ?? 0;
      if (flags & DELETED) continue;
      const isSelected = node === undefined && flags & SELECTED;
      if (isSelected || goes[ends[index * 2] ?? 0] || goes[ends[index * 2 + 1] ?? 0]) edges.push(index);
    }
    this.apply({ nodes, edges: Uint32Array.from(edges), deletes: true });
  }

  private apply(step: Step): void {
    this.perform(step, false);
    this.done.push(step);
    this.undone = [];
  }

  private travel(way: 'undo' | 'redo'): void {
    const [from, to] = way === 'undo' ? [this.done, this.undone] : [this.undone, this.done];
    const step = from.pop();
    if (!step) return;
    this.perform(step, way === 'undo');
    to.push(step);
  }

  private perform(step: Step, isBack: boolean): void {
    const { places, nodeFlags, edgeFlags } = this.columns;
    const { changed } = this;
    if ('x' in step) {
      const [x, y] = isBack ? [-step.x, -step.y] : [step.x, step.y];
      for (const index of step.nodes) {
        places[index * 4] = (places[index * 4] ?? 0) + x;
        places[index * 4 + 1] = (places[index * 4 + 1] ?? 0) + y;
        changed.places.add(index);
      }
      return;
    }
    const flags = step.deletes === isBack ? 0 : DELETED;
    for (const index of step.nodes) {
      if ((nodeFlags[index] ?? 0) & SELECTED) this.selectedNodes--;
      nodeFlags[index] = flags;
      changed.nodeFlags.add(index);
    }
    for (const index of step.edges) {
      if ((edgeFlags[index] ?? 0) & SELECTED) this.selectedEdges--;
      edgeFlags[index] = flags;
      changed.edgeFlags.add(index);
    }
  }

  private detail(index: number): Node {
    const node = this.nodes[index];
    if (!node) throw new Error(`There is no node ${String(index)}.`);
    const { places } = this.columns;
    return { ...node, position: { x: places[index * 4] ?? 0, y: places[index * 4 + 1] ?? 0 } };
  }

  private find(text: string, limit: number): { index: number; node: Node }[] {
    const found: { index: number; node: Node }[] = [];
    for (let index = 0; index < this.nodes.length && found.length < limit; index++) {
      if ((this.columns.nodeFlags[index] ?? 0) & DELETED) continue;
      if (String(this.nodes[index]?.data['label']).includes(text)) found.push({ index, node: this.detail(index) });
    }
    return found;
  }

  private save(): Uint8Array<ArrayBuffer> {
    const { nodeFlags, edgeFlags } = this.columns;
    const nodes = this.nodes.flatMap((_, index) => ((nodeFlags[index] ?? 0) & DELETED ? [] : [this.detail(index)]));
    const edges = this.edges.filter((_, index) => !((edgeFlags[index] ?? 0) & DELETED));
    return new TextEncoder().encode(JSON.stringify({ nodes, edges }));
  }

  private takePatch(): Patch {
    const { columns, changed } = this;
    const block = <T extends Float32Array | Uint8Array | Uint32Array>(
      range: Range,
      column: T,
      size: number,
    ): Block<T> | undefined => {
      const part = range.take();
      return part && { from: part.from, values: column.slice(part.from * size, part.to * size) as T };
    };
    const places = block(changed.places, columns.places, 4);
    const nodeFlags = block(changed.nodeFlags, columns.nodeFlags, 1);
    const labels = block(changed.labels, columns.labels, LABEL);
    const ends = block(changed.ends, columns.ends, 2);
    const edgeFlags = block(changed.edgeFlags, columns.edgeFlags, 1);
    return {
      nodeCount: columns.nodeCount,
      edgeCount: columns.edgeCount,
      ...(places && { places }),
      ...(nodeFlags && { nodeFlags }),
      ...(labels && { labels }),
      ...(ends && { ends }),
      ...(edgeFlags && { edgeFlags }),
      selected: { nodes: this.selectedNodes, edges: this.selectedEdges },
    };
  }
}

/** The buffers of an answer, to transfer them. */
export function buffersOf({ patch, text }: Answer): ArrayBuffer[] {
  const { places, nodeFlags, labels, ends, edgeFlags } = patch;
  const blocks = [places, nodeFlags, labels, ends, edgeFlags].flatMap((block) => (block ? [block.values.buffer] : []));
  return text ? [...blocks, text.buffer] : blocks;
}
