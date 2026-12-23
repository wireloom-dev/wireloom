// Design (a), the candidate to freeze: one signal per entity, derived facts as lazy `computed` values.
import { computed, signal, untracked, type Signal, type WritableSignal } from '@angular/core';
import {
  resolveEndpoints,
  resolveGeometry,
  sameEndpoints,
  sameGeometry,
  sameIds,
  type Counters,
  type Edge,
  type Endpoints,
  type EntityStore,
  type Geometry,
  type Move,
  type Node,
} from './model';
import { FlowIndexes } from './indexes';

/** Where an entity is defined when it is not a plain object: a signal to read, a function to apply a change. */
export interface NodeSource {
  readonly read: Signal<Node>;
  apply(next: Node): void;
}

/**
 * The slot of a node id. It exists as long as the node does, or an edge or child refers to the id, so that
 * `geometry` and `endpoints` follow a node that is added or removed later without any extra link signal.
 */
interface NodeSlot {
  /** A plain node (array source), the signal of a directive source, or nothing. */
  readonly cell: WritableSignal<Node | Signal<Node> | undefined>;
  source?: NodeSource | undefined;
  /** The object last seen from the array input: tells "the application changed it" from "we did". */
  base?: Node | undefined;
  geometry?: Signal<Geometry | undefined>;
}

interface EdgeSlot {
  readonly cell: WritableSignal<Edge | undefined>;
  endpoints?: Signal<Endpoints | undefined>;
}

export class SignalPerEntityStore implements EntityStore {
  readonly counters: Counters = { geometry: 0, endpoints: 0 };
  readonly indexes = new FlowIndexes();
  private readonly nodes = new Map<string, NodeSlot>();
  private readonly edges = new Map<string, EdgeSlot>();
  private readonly order = signal<readonly string[]>([], { equal: sameIds });
  private readonly edgeOrder = signal<readonly string[]>([], { equal: sameIds });
  /**
   * The array last seen or written back, and the ids whose signal has moved on since. They turn both a
   * write-back and a reconciliation into an array copy or walk plus work for what differs.
   */
  private array: readonly Node[] = [];
  private readonly stale = new Set<string>();
  private positions = new Map<string, number>();
  /** Bumped when a slot appears. Only reads of an id without a slot depend on it. */
  private readonly membership = signal(0);

  readonly nodeIds = this.order.asReadonly();
  readonly edgeIds = this.edgeOrder.asReadonly();

  node(id: string): Node | undefined {
    const slot = this.nodes.get(id);
    if (!slot) {
      this.membership();
      return undefined;
    }
    const value = slot.cell();
    return typeof value === 'function' ? value() : value;
  }

  geometry(id: string): Geometry | undefined {
    const slot = this.nodes.get(id);
    if (!slot) {
      this.membership();
      return undefined;
    }
    // Created on first read: a node nobody renders or queries carries no `computed` at all.
    slot.geometry ??= computed(
      () => {
        const node = this.node(id);
        if (!node) return undefined;
        const parent = node.parentId === undefined ? undefined : this.geometry(node.parentId);
        return resolveGeometry(node, parent, this.counters);
      },
      { equal: sameGeometry },
    );
    return slot.geometry();
  }

  endpoints(edgeId: string): Endpoints | undefined {
    const slot = this.edges.get(edgeId);
    if (!slot) {
      this.edgeOrder();
      return undefined;
    }
    slot.endpoints ??= computed(
      () => {
        const edge = slot.cell();
        if (!edge) return undefined;
        const source = this.geometry(edge.source);
        const target = this.geometry(edge.target);
        return source && target ? resolveEndpoints(source, target, this.counters) : undefined;
      },
      { equal: sameEndpoints },
    );
    return slot.endpoints();
  }

  /**
   * Reconciles an array into entity signals by id and reference, writing only what differs.
   * `held` are the ids of an open live transaction: unless the application changed them, they keep the
   * live value, which is what allows the write-back to wait until the transaction commits.
   */
  setNodes(next: readonly Node[], held?: ReadonlySet<string>): void {
    untracked(() => {
      if (this.sameShape(next)) this.patch(next, held);
      else this.restructure(next, held);
      this.array = next;
    });
  }

  setEdges(next: readonly Edge[]): void {
    untracked(() => {
      const ids: string[] = [];
      for (const edge of next) {
        ids.push(edge.id);
        this.writeEdge(edge);
      }
      const keep = new Set(ids);
      for (const id of this.edgeOrder()) if (!keep.has(id)) this.removeEdge(id);
      this.edgeOrder.set(ids);
    });
  }

  clear(): void {
    this.setEdges([]);
    this.setNodes([]);
  }

  move(moves: readonly Move[]): void {
    untracked(() => {
      for (const [id, position] of moves) {
        const node = this.node(id);
        if (node) this.writeNode(id, { ...node, position });
      }
    });
  }

  /** The array for a write-back. From now on it is what the application has seen. */
  snapshot(): readonly Node[] {
    return untracked(() => {
      const order = this.order();
      if (order.length !== this.array.length || order.some((id, i) => this.array[i]?.id !== id)) {
        this.positions = new Map(order.map((id, i) => [id, i]));
        this.array = order.map((id) => this.see(id));
      } else if (this.stale.size > 0) {
        const copy = this.array.slice();
        for (const id of this.stale) {
          const at = this.positions.get(id);
          if (at !== undefined) copy[at] = this.see(id);
        }
        this.array = copy;
      }
      this.stale.clear();
      return this.array;
    });
  }

  private see(id: string): Node {
    const node = this.node(id) as Node;
    (this.nodes.get(id) as NodeSlot).base = node;
    return node;
  }

  /** The same ids in the same order as the last array, and nothing added or removed since. */
  private sameShape(next: readonly Node[]): boolean {
    const order = this.order();
    return (
      next.length === this.array.length &&
      next.length === order.length &&
      next.every((node, i) => node.id === order[i] && node.id === this.array[i]?.id)
    );
  }

  private patch(next: readonly Node[], held: ReadonlySet<string> | undefined): void {
    const differs = [...this.stale];
    next.forEach((node, i) => {
      if (node !== this.array[i] && !this.stale.has(node.id)) differs.push(node.id);
    });
    for (const id of differs) {
      const at = this.positions.get(id);
      const node = at === undefined ? undefined : next[at];
      if (node) this.reconcile(node, held);
    }
  }

  private restructure(next: readonly Node[], held: ReadonlySet<string> | undefined): void {
    const ids = next.map((node) => node.id);
    const keep = new Set(ids);
    this.positions = new Map(ids.map((id, i) => [id, i]));
    for (const node of next) this.reconcile(node, held);
    for (const id of this.order()) if (!keep.has(id)) this.writeNode(id, undefined);
    this.order.set(ids);
    for (const id of this.nodes.keys()) if (!keep.has(id)) this.release(id);
  }

  /** The application's object wins over the live value, unless it is one that it has not changed. */
  private reconcile(node: Node, held: ReadonlySet<string> | undefined): void {
    const slot = this.slot(node.id);
    if (held?.has(node.id) && slot.base === node) return;
    slot.base = node;
    if (slot.cell() !== node) this.writeNode(node.id, node);
    this.stale.delete(node.id);
  }

  /** Applies one node value: the only place a node signal is written. Indexes follow here, without effects. */
  writeNode(id: string, next: Node | undefined): void {
    const slot = this.slot(id);
    const previous = untracked(() => this.node(id));
    if (previous === next) return;
    this.indexes.nodeWritten(id, next);
    this.stale.add(id);
    if (next?.parentId !== undefined) this.slot(next.parentId);
    if (slot.source) {
      if (next) slot.source.apply(next);
    } else {
      slot.cell.set(next);
    }
  }

  /** Inserts or replaces one edge. */
  writeEdge(edge: Edge): void {
    let slot = this.edges.get(edge.id);
    const previous = slot && untracked(slot.cell);
    if (previous === edge) return;
    this.slot(edge.source);
    this.slot(edge.target);
    this.indexes.edgeWritten(edge.id, previous, edge);
    if (slot) slot.cell.set(edge);
    else this.edges.set(edge.id, (slot = { cell: signal<Edge | undefined>(edge) }));
  }

  removeEdge(id: string): void {
    const slot = this.edges.get(id);
    if (!slot) return;
    const previous = untracked(slot.cell);
    this.indexes.edgeWritten(id, previous, undefined);
    slot.cell.set(undefined);
    this.edges.delete(id);
    if (previous) {
      this.release(previous.source);
      this.release(previous.target);
    }
  }

  edge(id: string): Edge | undefined {
    const slot = this.edges.get(id);
    if (!slot) {
      this.edgeOrder();
      return undefined;
    }
    return slot.cell();
  }

  /** Adds or removes an id in the renderer's order, for changes that do not come as an array. */
  place(id: string, present: boolean, index?: number): void {
    untracked(() => {
      const ids = this.order().filter((other) => other !== id);
      if (present) ids.splice(index ?? ids.length, 0, id);
      this.order.set(ids);
      if (!present) this.release(id);
    });
  }

  /** Makes a directive the source of a node. */
  attach(id: string, source: NodeSource): void {
    const slot = this.slot(id);
    slot.source = source;
    slot.cell.set(source.read);
    this.sourceChanged(id);
    if (!untracked(this.order).includes(id)) this.place(id, true);
  }

  /** The application changed a directive's inputs: the only thing the indexes cannot see by themselves. */
  sourceChanged(id: string): void {
    const next = untracked(() => this.node(id));
    if (next?.parentId !== undefined) this.slot(next.parentId);
    this.indexes.nodeWritten(id, next);
  }

  detach(id: string): void {
    const slot = this.nodes.get(id);
    if (!slot?.source) return;
    this.indexes.nodeWritten(id, undefined);
    slot.source = undefined;
    slot.cell.set(undefined);
    this.place(id, false);
  }

  placeEdge(edge: Edge): void {
    this.writeEdge(edge);
    untracked(() => {
      if (!this.edgeOrder().includes(edge.id)) this.edgeOrder.update((ids) => [...ids, edge.id]);
    });
  }

  dropEdge(id: string): void {
    this.removeEdge(id);
    untracked(() => this.edgeOrder.update((ids) => ids.filter((other) => other !== id)));
  }

  /** The number of slots and of `computed` values that exist, for the laziness test. */
  statistics(): { slots: number; geometries: number } {
    let geometries = 0;
    for (const slot of this.nodes.values()) if (slot.geometry) geometries++;
    return { slots: this.nodes.size, geometries };
  }

  private slot(id: string): NodeSlot {
    let slot = this.nodes.get(id);
    if (!slot) {
      this.nodes.set(id, (slot = { cell: signal<Node | Signal<Node> | undefined>(undefined) }));
      untracked(() => this.membership.update((v) => v + 1));
    }
    return slot;
  }

  private release(id: string): void {
    const slot = this.nodes.get(id);
    if (slot && untracked(slot.cell) === undefined && !this.indexes.references(id)) this.nodes.delete(id);
  }
}
