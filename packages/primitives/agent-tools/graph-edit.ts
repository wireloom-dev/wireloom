import { Injector, inject, runInInjectionContext } from '@angular/core';
import {
  addChange,
  addEdge,
  calculateNodePosition,
  dataChange,
  getEdgeId,
  getElementsToRemove,
  isConnectionValid,
  moveNodes,
  removeChange,
  updateChange,
  type Connection,
  type Edge,
  type Node,
  type XYPosition,
} from '@wireloom/kernel';
import {
  DRAG_MODIFIERS,
  EdgesState,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  HandleRegistry,
  ID_FACTORY,
  NodesState,
  ViewportState,
  injectExtensions,
  type FlowElements,
  type MaybePromise,
  type SkippedElement,
} from '@wireloom/primitives';
import { flowEnd } from './flow-end';
import { handleOf } from './handle-of';
import { placeNodes } from './place-nodes';

/** A node as an agent adds it. */
export type NewNode = Partial<Node>;
/** An edge as an agent adds it. */
export type NewEdge = Partial<Edge> & Pick<Edge, 'source' | 'target'>;
/** The fields of an element to change. */
export type Update<Element> = Partial<Element> & { readonly id: string };

/** Everything one edit may do. It happens in this order: remove, add, update; nodes before edges. */
export interface GraphPatch {
  readonly remove?: { readonly nodes?: readonly string[]; readonly edges?: readonly string[] };
  readonly add?: { readonly nodes?: readonly NewNode[]; readonly edges?: readonly NewEdge[] };
  readonly update?: { readonly nodes?: readonly Update<Node>[]; readonly edges?: readonly Update<Edge>[] };
}

type Operation = 'add' | 'update' | 'remove';
/** Ids by what happens to them. */
type Ids = Readonly<Record<Operation, Set<string>>>;

/** What an edit has done, by id. */
export interface EditResult {
  readonly nodes: Readonly<Record<Operation, string[]>>;
  readonly edges: Readonly<Record<Operation, string[]>>;
  /** What was left as it was, and why. */
  readonly skipped: SkippedElement[];
}

/** The reasons that are given in more than one place. */
export const notAccepted = 'The application did not accept the change.';
export const unknown = (kind: string): string => `There is no ${kind} with this id.`;
const known = (kind: string): string => `Another ${kind} has this id already.`;
const unchanged = 'It is like this already.';

const noIds = (): Ids => ({ add: new Set(), update: new Set(), remove: new Set() });

/** What is read of a change. */
interface ElementChange {
  readonly id: string;
  readonly type: string;
}

/** Goes on at once when nobody has to wait, so that an edit stays inside the transaction around it. */
function next<Value, Result>(value: MaybePromise<Value>, then: (value: Value) => Promise<Result>): Promise<Result> {
  return value instanceof Promise ? value.then(then) : then(value);
}

/** Thrown to take back a preview. */
const endOfPreview = new Error('This was a preview.');

/**
 * Waits until what was written is applied. Inside of a transaction that is when the function of the
 * transaction has returned.
 *
 * @param transactions - the write path
 */
export async function afterTransaction(transactions: FlowTransactions): Promise<void> {
  if (transactions.openMeta()) await Promise.resolve();
}

/** Whether two values are equal, as far as `after`, which is plain data, goes. */
function isSame(before: unknown, after: unknown): boolean {
  if (Object.is(before, after)) return true;
  if (typeof before !== 'object' || typeof after !== 'object' || !before || !after) return false;
  const names = Object.keys(after);
  return (
    Array.isArray(before) === Array.isArray(after) &&
    names.length === Object.keys(before).length &&
    names.every((name) => Object.hasOwn(before, name) && isSame(Reflect.get(before, name), Reflect.get(after, name)))
  );
}

/** The fields that are different, or `undefined` when none is. */
function differing(before: object, after: object): Record<string, unknown> | undefined {
  const changed = Object.entries(after).filter(([name, value]) => !isSame(Reflect.get(before, name), value));
  return changed.length > 0 ? Object.fromEntries(changed) : undefined;
}

/**
 * One edit of the diagram, by the rules that hold for a person: the flags of the elements, their extents and
 * the guards of the application. Make it in the injection context of the flow, and use it once.
 *
 * Everything it writes is one transaction, also behind a guard that takes its time. It joins the
 * transaction that is open around it, unless it has to wait.
 */
export class GraphEdit {
  private readonly injector = inject(Injector);
  private readonly transactions = inject(FlowTransactions);
  private readonly events = inject(FlowEvents);
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly options = inject(FlowOptions);
  private readonly viewport = inject(ViewportState);
  private readonly idFactory = inject(ID_FACTORY, { optional: true });
  private readonly dragModifiers = injectExtensions(DRAG_MODIFIERS);
  private readonly end = flowEnd(this.transactions);
  private readonly handleSources = { nodes: this.nodes, options: this.options, handles: inject(HandleRegistry) };

  private skipped: SkippedElement[] = [];
  /** What was written, before the interceptors and the application have seen it. */
  private written = { nodes: noIds(), edges: noIds() };

  /**
   * Does it. An error in the code of the application is thrown before a promise is returned when nobody had to
   * wait, so that the transaction around the edit is taken back.
   *
   * @param patch - what to do
   * @param label - the label of the transaction when there is none around it
   */
  apply({ add = {}, update = {}, remove = {} }: GraphPatch, label: string): Promise<EditResult> {
    const meta = this.transactions.openMeta() ?? { origin: 'api', label };
    const newEdges = add.edges ?? [];
    // A guard has to find the nodes its connection is about, so it is asked in a preview of the edit.
    const isMixed = newEdges.length > 0 && Boolean(add.nodes ?? remove.nodes ?? remove.edges);
    const start = (): Promise<EditResult> => {
      const nodes = this.plan(add.nodes ?? []);
      return next(this.askToRemove(remove), (removed) => {
        const writeNodes = (): void => {
          this.writeNodes(removed, nodes);
        };
        const asked = this.askForEdges(newEdges, (ask) => {
          if (isMixed) this.preview(writeNodes, ask);
          else ask();
        });
        return next(asked, (edges) => {
          const write = (): void => {
            writeNodes();
            for (const node of update.nodes ?? []) this.updateNode(node);
            for (const edge of edges) this.addEdge(edge);
            for (const edge of update.edges ?? []) this.updateEdge(edge);
          };
          return this.write(write, meta, removed);
        });
      });
    };
    // A preview is taken back, and only a transaction of its own can be.
    return isMixed ? afterTransaction(this.transactions).then(start) : start();
  }

  private skip(id: string, reason: string): void {
    this.skipped.push({ id, reason });
  }

  /** Writes in one transaction, and finds out what the interceptors and the application have let through. */
  private write(
    write: () => void,
    meta: Parameters<FlowTransactions['transact']>[1],
    removed: FlowElements,
  ): Promise<EditResult> {
    const left = { nodes: noIds(), edges: noIds() };
    const changesets: { readonly ids: Ids; readonly changes: { toArray(): readonly ElementChange[] } }[] = [];
    // Kept and not read: a handler that comes later may still take something out.
    const stops = [
      this.events.on('nodeChanges', (changes) => changesets.push({ ids: left.nodes, changes })),
      this.events.on('edgeChanges', (changes) => changesets.push({ ids: left.edges, changes })),
    ];
    const stop = (): void => {
      for (const end of stops) end();
    };
    try {
      // Not when the flow has gone while a guard made up its mind. The modifiers of a drag may inject something.
      if (!this.end.aborted) {
        runInInjectionContext(this.injector, () => {
          this.transactions.transact(write, meta);
        });
      }
    } catch (error) {
      stop();
      throw error;
    }
    return afterTransaction(this.transactions).then(() => {
      stop();
      for (const { ids, changes } of changesets) {
        for (const { id, type } of changes.toArray()) {
          ids[type === 'add' || type === 'remove' ? type : 'update'].add(id);
        }
      }
      this.tellDeleted({
        nodes: removed.nodes.filter(({ id }) => left.nodes.remove.has(id)),
        edges: removed.edges.filter(({ id }) => left.edges.remove.has(id)),
      });
      return { nodes: this.outcome('nodes', left), edges: this.outcome('edges', left), skipped: this.skipped };
    });
  }

  /** What was written and let through. The rest is skipped. */
  private outcome(kind: 'nodes' | 'edges', left: Readonly<Record<'nodes' | 'edges', Ids>>): EditResult['nodes'] {
    const through = left[kind];
    const of = (operation: Operation): string[] =>
      [...this.written[kind][operation]].filter((id) => {
        // An update of an element that was added by the same edit is a part of its `add`.
        if (through[operation].has(id) || (operation === 'update' && through.add.has(id))) return true;
        this.skip(id, notAccepted);
        return false;
      });
    return { add: of('add'), update: of('update'), remove: of('remove') };
  }

  /** Does something as if it had been written, and takes the writing back. Nobody hears of it. */
  private preview(write: () => void, then: () => void): void {
    const { skipped, written } = this;
    // What it does is no result.
    [this.skipped, this.written] = [[], { nodes: noIds(), edges: noIds() }];
    try {
      this.transactions.transact(() => {
        write();
        [this.skipped, this.written] = [skipped, written];
        then();
        throw endOfPreview;
      });
    } catch (error) {
      if (error !== endOfPreview) throw error;
    }
  }

  // --- Removing

  private askToRemove({ nodes = [], edges = [] }: NonNullable<GraphPatch['remove']>): MaybePromise<FlowElements> {
    const candidates = getElementsToRemove({
      nodesToRemove: nodes.map((id) => ({ id })),
      edgesToRemove: edges.map((id) => ({ id })),
      nodes: this.nodes.list(),
      // With the default options, which may say that an edge stays.
      edges: this.edges.ids().flatMap((id) => this.edges.edge(id) ?? []),
    });
    const accept = (accepted: FlowElements | null): FlowElements => {
      const left = accepted ?? { nodes: [], edges: [] };
      this.skipRefused('node', nodes, candidates.nodes, left.nodes, (id) => this.nodes.node(id));
      this.skipRefused('edge', edges, candidates.edges, left.edges, (id) => this.edges.edge(id));
      return left;
    };
    if (candidates.nodes.length + candidates.edges.length === 0) return accept(null);
    const answer = this.transactions.beforeDelete(candidates);
    return answer instanceof Promise ? answer.then(accept) : accept(answer);
  }

  private skipRefused(
    kind: string,
    wanted: readonly string[],
    candidates: readonly { readonly id: string }[],
    accepted: readonly { readonly id: string }[],
    find: (id: string) => unknown,
  ): void {
    const [possible, going] = [candidates, accepted].map((list) => new Set(list.map(({ id }) => id)));
    for (const id of new Set(wanted)) {
      if (going?.has(id)) continue;
      const reason = possible?.has(id)
        ? 'The application does not allow to delete it.'
        : `The ${kind} cannot be deleted.`;
      this.skip(id, find(id) ? reason : unknown(kind));
    }
  }

  /** As the delete key does. */
  private tellDeleted(deleted: FlowElements): void {
    if (deleted.edges.length > 0) this.events.emit('edgesDelete', deleted.edges);
    if (deleted.nodes.length > 0) this.events.emit('nodesDelete', deleted.nodes);
    if (deleted.edges.length + deleted.nodes.length > 0) this.events.emit('delete', deleted);
  }

  // --- Nodes

  private writeNodes(removed: FlowElements, added: readonly Node[]): void {
    const { nodes, edges } = this.written;
    // As they are now: the flow may have changed while a guard made up its mind.
    const goingNodes = removed.nodes.filter(({ id }) => this.nodes.node(id));
    const goingEdges = removed.edges.filter(({ id }) => this.edges.edge(id));
    for (const { id } of goingNodes) nodes.remove.add(id);
    for (const { id } of goingEdges) edges.remove.add(id);
    this.transactions.commit({
      nodeChanges: goingNodes.map(({ id }) => removeChange(id)),
      edgeChanges: goingEdges.map(({ id }) => removeChange(id)),
    });
    for (const node of added) {
      const { id, parentId } = node;
      if (this.nodes.node(id) || nodes.remove.has(id)) this.skip(id, known('node'));
      else if (parentId !== undefined && !this.nodes.node(parentId))
        this.skip(id, `There is no node "${parentId}" to put it in.`);
      else {
        this.transactions.commit({ nodeChanges: [addChange(node)] });
        nodes.add.add(id);
      }
    }
  }

  /** The new nodes in full, parents first, with an id and a position for those that came without. */
  private plan(inputs: readonly NewNode[]): Node[] {
    if (inputs.length === 0) return [];
    const ids = new Set(inputs.flatMap(({ id }) => id ?? []));
    const ordered = new Set<NewNode>();
    const visited = new Set<NewNode>();
    const visit = (node: NewNode): void => {
      if (visited.has(node)) return;
      visited.add(node);
      const parent = node.parentId !== undefined && inputs.find(({ id }) => id === node.parentId);
      if (parent) visit(parent);
      ordered.add(node);
    };
    inputs.forEach(visit);

    const nodeOrigin = this.options.get('nodeOrigin')();
    const present = [...this.nodes.list(), ...inputs.filter((node): node is Node => node.position !== undefined)];
    const positions = new Map<NewNode, XYPosition>();
    for (const parentId of new Set(inputs.map((node) => node.parentId))) {
      const siblings = <Element extends NewNode>(list: readonly Element[]) =>
        list.filter((node) => node.parentId === parentId);
      const missing = siblings([...ordered]).filter(({ position }) => !position);
      if (missing.length === 0) continue;
      const places = placeNodes(missing, siblings(present), nodeOrigin);
      missing.forEach((node, index) => positions.set(node, places[index] ?? { x: 0, y: 0 }));
    }
    return Array.from(ordered, (node) => {
      const id = node.id ?? this.newNodeId(node, ids);
      ids.add(id);
      return { ...node, id, position: node.position ?? positions.get(node) ?? { x: 0, y: 0 }, data: node.data ?? {} };
    });
  }

  private newNodeId(node: NewNode, taken: ReadonlySet<string>): string {
    const made = this.idFactory?.('node', node);
    if (made !== undefined) return made;
    let number = this.nodes.ids().length + 1;
    while (taken.has(`node-${number.toString()}`) || this.nodes.node(`node-${number.toString()}`)) number += 1;
    return `node-${number.toString()}`;
  }

  private updateNode({ id, position, data, ...fields }: Update<Node>): void {
    const node = this.nodes.node(id);
    if (!node) {
      this.skip(id, unknown('node'));
      return;
    }
    const changedData = data && differing(node.data, data);
    const changed = differing(node, fields);
    if (changedData) this.transactions.commit({ nodeChanges: [dataChange(id, changedData)] });
    if (changed) this.transactions.commit({ nodeChanges: [updateChange<Node>(id, changed)] });
    const isChanged = Boolean(changedData ?? changed);
    const reason = position && !isSame(node.position, position) ? this.move(id, position) : unchanged;
    if (isChanged || !reason) this.written.nodes.update.add(id);
    // A part that was refused is told, also when the rest was done.
    if (reason && !(isChanged && reason === unchanged)) this.skip(id, reason);
  }

  /** Moves a node as far as its flags, the grid and its extent allow. Returns the reason when it stays. */
  private move(id: string, position: XYPosition): string | undefined {
    const lookup = this.nodes.lookup();
    const node = lookup.get(id);
    const nodesDraggable = this.options.get('nodesDraggable')();
    if (!node || !(node.draggable ?? nodesDraggable)) return 'The node cannot be moved.';
    const options = {
      nodesDraggable,
      nodeOrigin: this.options.get('nodeOrigin')(),
      nodeExtent: this.options.get('nodeExtent')(),
      snapToGrid: this.options.get('snapToGrid')(),
      snapGrid: this.options.get('snapGrid')(),
      modifiers: this.dragModifiers,
    };
    // Where it is shown, which is not its `position` when that is outside of its extent.
    const { position: from } = calculateNodePosition({
      nodeId: id,
      nextPosition: node.internals.positionAbsolute,
      nodeLookup: lookup,
      nodeOrigin: options.nodeOrigin,
      nodeExtent: options.nodeExtent,
    });
    const nodeChanges = moveNodes(
      [id],
      { x: position.x - from.x, y: position.y - from.y },
      {
        viewport: this.viewport.viewport(),
        geometry: { nodes: lookup, children: (parentId) => this.nodes.children(parentId) },
        options,
      },
    );
    if (nodeChanges.length === 0) return 'The node cannot go there: it is as near as its area or the grid allows.';
    this.transactions.commit({ nodeChanges });
    return undefined;
  }

  // --- Edges

  /**
   * Asks for each new edge, one after the other: the application may ask the user.
   *
   * @param inputs - the edges as the agent wants them
   * @param within - where to ask: in a preview, or at once
   */
  private askForEdges(inputs: readonly NewEdge[], within: (ask: () => void) => void): MaybePromise<Edge[]> {
    const accepted: Edge[] = [];
    const left = [...inputs];
    const go = (): MaybePromise<Edge[]> => {
      let waiting: Promise<void> | undefined;
      if (left.length > 0 && !this.end.aborted) {
        within(() => {
          for (let edge = left.shift(); edge; edge = waiting ? undefined : left.shift()) {
            waiting = this.askToConnect(edge, accepted);
          }
        });
      }
      return waiting ? waiting.then(go) : accepted;
    };
    return go();
  }

  /** Asks whether a connection may be made, and adds what comes out to `accepted`. */
  private askToConnect(input: NewEdge, accepted: Edge[]): Promise<void> | undefined {
    const name = input.id ?? `${input.source}>${input.target}`;
    const from = handleOf(
      { nodeId: input.source, handleId: input.sourceHandle ?? null, type: 'source' },
      this.handleSources,
    );
    const to = handleOf(
      { nodeId: input.target, handleId: input.targetHandle ?? null, type: 'target' },
      this.handleSources,
    );
    if (typeof from === 'string' || typeof to === 'string') {
      this.skip(name, typeof from === 'string' ? from : (to as string));
      return undefined;
    }
    const connection: Connection = {
      source: from.nodeId,
      sourceHandle: from.handleId,
      target: to.nodeId,
      targetHandle: to.handleId,
    };
    const refuse = (): void => {
      this.skip(name, 'The application does not allow this connection.');
    };
    const isValid = isConnectionValid(from, to, {
      connectionMode: this.options.get('connectionMode')(),
      isValidConnection: () =>
        runInInjectionContext(this.injector, () => from.isValidConnection?.(connection) ?? true) &&
        this.transactions.canConnect(connection),
    });
    if (!isValid) {
      refuse();
      return undefined;
    }
    const accept = (made: Edge | Connection | null): void => {
      if (!made) refuse();
      // An edge of the guard is the edge. A connection only says where the edge of the agent goes.
      else if ('id' in made) accepted.push(made);
      else {
        const edge = { ...input, ...made };
        accepted.push({ ...edge, id: input.id ?? this.idFactory?.('edge', edge) ?? getEdgeId(edge) });
      }
    };
    const answer = this.transactions.beforeConnect(connection);
    if (answer instanceof Promise) return answer.then(accept);
    accept(answer);
    return undefined;
  }

  private addEdge(input: Edge): void {
    const before = this.edges.list();
    const edge = addEdge(input, [...before])[before.length];
    const lost = [input.source, input.target].find((id) => !this.nodes.node(id));
    if (lost !== undefined) this.skip(input.id, `There is no node "${lost}".`);
    else if (!edge) this.skip(input.id, 'An edge connects the same handles already.');
    else if (this.edges.edge(edge.id) || this.written.edges.remove.has(edge.id)) this.skip(edge.id, known('edge'));
    else {
      this.transactions.commit({ edgeChanges: [addChange(edge)] });
      this.written.edges.add.add(edge.id);
    }
  }

  private updateEdge({ id, data, ...fields }: Update<Edge>): void {
    const edge = this.edges.edge(id);
    if (!edge) {
      this.skip(id, unknown('edge'));
      return;
    }
    const changedData = data && differing(edge.data ?? {}, data);
    const changed = differing(edge, fields);
    if (changedData) this.transactions.commit({ edgeChanges: [dataChange(id, changedData)] });
    if (changed) this.transactions.commit({ edgeChanges: [updateChange<Edge>(id, changed)] });
    if (changedData ?? changed) this.written.edges.update.add(id);
    else this.skip(id, unchanged);
  }
}
