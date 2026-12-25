import { computed, inject, linkedSignal, signal, untracked, type Signal, type WritableSignal } from '@angular/core';
import {
  applyEdgeChanges,
  createMarkerIds,
  dataChange,
  errorMessages,
  getConnectionLookupKey,
  getElevatedEdgeZIndex,
  isEdgeBase,
  resolveEdgeEndpoints,
  updateConnectionLookup,
  type Edge,
  type EdgeChange,
  type EdgeEndpoints,
  type EdgeEndpointsResult,
  type EdgeZIndexNode,
  type MarkerProps,
  type NodeConnection,
  type NodeGeometry,
  type NodeHandleBounds,
} from '@wireloom/kernel';
import { EdgesState, FlowOptions, FlowTransactions, NodesState } from '../../contracts';
import type {
  ArrayBinding,
  ArraySource,
  ElementUpdate,
  EntitySource,
  ListUpdate,
  NodeConnectionsQuery,
  Unregister,
  UpdateOptions,
} from '../../types';
import { Cell } from '../../utils/cell';
import { injectLazy } from '../../utils/inject-lazy';
import { isFollowed } from '../../utils/is-followed';
import { shallowEqual } from '../../utils/shallow-equal';
import { ArrayLink } from './array-link';
import { ConnectionIndex, type ConnectionPlace } from './connection-index';
import { DeclaredEdges } from './declared-edges';
import { applied, changeTo, changesBetween, dataUpdate } from './edge-changes';
import { EdgeProblems, type EdgeProblem } from './edge-problems';
import { sameItems } from '../../utils/equality';
import { sameEnds } from './same';

declare const ngDevMode: unknown;

/** What follows from one edge. Each part is made when it is first read. */
interface EdgeFacts {
  withDefaults?: Signal<Edge | undefined>;
  atHidden?: Signal<boolean>;
  endpoints?: Signal<EdgeEndpoints | undefined>;
  zIndex?: Signal<number>;
  /** The end points that were worked out last. */
  known?: EdgeEndpoints | undefined;
}

/** What one reader of the changes has not heard of. */
interface ChangeLog {
  ids: Set<string>;
  /** What all edges have in common, as the reader has last seen it. */
  common?: unknown;
  /** The edges of directives, whose writes nobody sees. */
  declared: readonly Edge[];
}

/** What was last known about a node at the end of an edge. */
interface NodeMark {
  readonly geometry: NodeGeometry | undefined;
  readonly handles: NodeHandleBounds | undefined;
}

/**
 * One signal per edge of the array, one source per edge of a directive, and a `computed` for each fact
 * that somebody reads.
 *
 * Everything that changes the edges of the array ends in {@link DefaultEdgesState.fill}, which compares
 * the new list with the old one and writes the signals and indexes of the edges that differ.
 */
export class DefaultEdgesState extends EdgesState {
  private readonly nodes = inject(NodesState);
  private readonly options = inject(FlowOptions);
  private readonly transactions = injectLazy(FlowTransactions);

  /** The edges of the array. Never the array of the application itself, which it may change. */
  private readonly array = signal<readonly Edge[]>([]);
  private readonly arrayIds = signal<readonly string[]>([], { equal: sameItems });
  private readonly cells = new Map<string, Cell<Edge | undefined>>();
  private readonly facts = new Map<string, EdgeFacts>();
  private readonly declared = new DeclaredEdges(this.arrayIds);
  private readonly link = new ArrayLink({
    read: () => untracked(this.array),
    fill: (edges) => {
      this.fill(edges);
    },
    drafting: () => this.drafting,
  });
  private readonly problems = new EdgeProblems((id) => this.problemOf(id));
  private drafting = false;

  private readonly index = new ConnectionIndex();
  private readonly selected = new Set<string>();
  private readonly selectionVersion = signal(0);
  private readonly markerVersion = signal(0);

  private readonly connectionMode = this.options.get('connectionMode');
  private readonly defaults = computed(
    () => {
      const defaults = this.options.get('defaultEdgeOptions')();
      return Object.keys(defaults).length > 0 ? defaults : undefined;
    },
    { equal: shallowEqual },
  );

  /** Changes to the edges of the array that concern where an edge starts or ends. */
  private readonly writes = signal(0);
  /** The same for what no write path sees. */
  private readonly otherChanges = linkedSignal<unknown, number>({
    source: () => [this.connectionMode(), this.declared.connecting()],
    computation: (_, previous) => (previous?.value ?? -1) + 1,
  });
  /** For {@link DefaultEdgesState.takeChangedIds} and for {@link DefaultEdgesState.takeWrites}. */
  private readonly ends: ChangeLog = { ids: new Set(), declared: [] };
  private readonly looks: ChangeLog = { ids: new Set(), declared: [] };
  /** The same as {@link DefaultEdgesState.ends} for an edge layer that draws, from its first question on. */
  private layerEnds: ChangeLog | undefined;
  /** Counts how often something came into {@link DefaultEdgesState.looks} after it was read. */
  private readonly looked = signal(0);
  /** What the ends of the nodes were for somebody who does not say which nodes have changed. */
  private marks = { epoch: -1, nodes: new Map<string, NodeMark>() };
  /** What the look of every edge depends on, beyond the edge and its nodes. */
  private readonly common = computed(() => [this.defaults(), this.connectionMode(), this.stacking()]);

  override readonly ids = computed(() => {
    const declared = this.declared.ids();
    return declared.length > 0 ? [...this.arrayIds(), ...declared] : this.arrayIds();
  });
  private readonly positions = computed(() => new Map(this.ids().map((id, index) => [id, index])));
  private readonly all = computed(() => {
    const declared = this.declared.edges();
    return declared.length > 0 ? [...this.array(), ...declared] : this.array();
  });
  override readonly selectedIds = computed(
    (): readonly string[] => {
      this.selectionVersion();
      const declared = this.declared.edges().flatMap(({ id, selected }) => (selected ? [id] : []));
      return [...this.inOrder(this.selected), ...declared];
    },
    { equal: sameItems },
  );
  override readonly markers = computed(
    (): readonly MarkerProps[] => {
      this.markerVersion();
      const { markerStart, markerEnd } = this.options.get('defaultEdgeOptions')();
      return createMarkerIds([...untracked(this.array), ...this.declared.edges()], {
        id: this.options.get('id')(),
        defaultColor: this.options.get('defaultMarkerColor')(),
        ...(markerStart && { defaultMarkerStart: markerStart }),
        ...(markerEnd && { defaultMarkerEnd: markerEnd }),
      });
    },
    { equal: (a, b) => sameItems(a, b, shallowEqual) },
  );
  override readonly arrayConnected = this.link.connected;
  override readonly writeEpoch = computed(() => [this.looked(), this.common(), this.declared.edges()]);
  override readonly geometryEpoch = computed(() => this.writes() + this.otherChanges() + this.nodes.geometryEpoch());

  override edge(id: string): Edge | undefined {
    this.link.pull();
    const facts = this.defaults() && this.factsOf(id);
    if (!facts) return this.raw(id);
    facts.withDefaults ??= computed(() => {
      const edge = this.raw(id);
      return edge && { ...this.defaults(), ...edge };
    });
    return facts.withDefaults();
  }

  override endpoints(id: string): EdgeEndpoints | undefined {
    this.link.pull();
    const facts = this.factsOf(id);
    if (!facts) return undefined;
    if (isFollowed()) {
      facts.endpoints ??= computed(() => {
        // As upstream, an edge is not drawn to a hidden node. A signal of its own, so that a node which
        // only moves or is selected costs nothing here.
        facts.atHidden ??= computed(() => this.isAtHidden(id));
        return facts.atHidden() ? undefined : this.endpointsNow(id, facts);
      });
    }
    if (facts.endpoints) return facts.endpoints();
    return this.isAtHidden(id) ? undefined : this.endpointsNow(id, facts);
  }

  override zIndex(id: string): number {
    this.link.pull();
    const facts = this.factsOf(id);
    if (!facts) return 0;
    if (isFollowed()) facts.zIndex ??= computed(() => this.zIndexNow(id));
    return facts.zIndex ? facts.zIndex() : this.zIndexNow(id);
  }

  override connections(query: NodeConnectionsQuery): readonly NodeConnection[] {
    this.link.pull();
    const place = this.index.place(query.nodeId, query.type, query.handleId);
    place.connections ??= computed(() => this.connectionsAt(place, query), {
      equal: (a, b) => sameItems(a, b, shallowEqual),
    });
    return place.connections();
  }

  override list(): readonly Edge[] {
    this.link.pull();
    return this.all();
  }

  override setEdges(edges: ListUpdate<Edge>): void {
    this.link.arrive();
    const before = untracked(this.all);
    const after = this.unique(typeof edges === 'function' ? edges([...before]) : edges);
    this.transactions().commit(changesBetween(before, after));
  }

  override addEdges(edges: Edge | readonly Edge[]): void {
    this.link.arrive();
    const before = untracked(this.all);
    const after = this.unique([...before, ...(Array.isArray(edges) ? (edges as readonly Edge[]) : [edges as Edge])]);
    // Behind the ones that are there; `after` has the new value of an id that exists, which is not added.
    const edgeChanges = changesBetween([], after.slice(before.length)).edgeChanges ?? [];
    this.transactions().commit({ edgeChanges });
  }

  override updateEdge(id: string, update: ElementUpdate<Edge>, options: UpdateOptions = {}): void {
    this.change(id, (edge) => {
      const fields = typeof update === 'function' ? update(edge) : update;
      return changeTo(edge, options.replace && isEdgeBase(fields) ? fields : { ...edge, ...fields });
    });
  }

  override updateEdgeData(
    id: string,
    update: ElementUpdate<Edge, Partial<NonNullable<Edge['data']>>>,
    options: UpdateOptions = {},
  ): void {
    this.change(id, (edge) => {
      const data = typeof update === 'function' ? (update as (edge: Edge) => Record<string, unknown>)(edge) : update;
      return options.replace ? dataChange(id, data, true) : dataUpdate(edge, data);
    });
  }

  override apply(changes: readonly EdgeChange[], order?: readonly string[]): void {
    const before = untracked(this.array);
    if (!this.drafting) this.writeDeclared(changes);
    if (this.drafting || untracked(this.arrayConnected)) {
      this.fill(applied(before, changes, order));
    }
    if (!this.drafting) this.link.applied(changes, before, order);
  }

  override draft(): Unregister {
    const before = untracked(this.array);
    const all = untracked(this.all);
    this.drafting = true;
    // One list for all edges, so that a write to the edge of a directive is seen but not made.
    this.declared.hide(true);
    this.fill(all);
    return () => {
      if (!this.drafting) return;
      this.fill(before);
      // Nobody was told during the draft what there was to draw before it.
      bump(this.looked);
      this.declared.hide(false);
      this.drafting = false;
      this.link.pull();
    };
  }

  /**
   * The ids of the edges whose end points changed, that came or went since the last call.
   *
   * @param nodeIds - the nodes that have changed, from `NodesState.takeChangedIds()`. Without them every
   *   node that has an edge is looked at.
   * @param reader - who asks
   */
  override takeChangedIds(nodeIds?: readonly string[], reader?: 'spatial' | 'layer'): readonly string[] {
    return untracked(() => [
      ...this.take(
        reader === 'layer' ? (this.layerEnds ??= { ids: new Set(), declared: [] }) : this.ends,
        this.connectionMode(),
        this.declared.connecting(),
        sameEnds,
        nodeIds ?? this.changedNodes(),
      ),
    ]);
  }

  override takeWrites(nodes: ReadonlyMap<string, number>): Iterable<string> {
    // A draft is not drawn.
    if (this.drafting) return [];
    this.link.pull();
    return untracked(() => {
      const moved = [...nodes.keys()].filter((id) => nodes.get(id));
      return this.take(this.looks, this.common(), this.declared.edges(), Object.is, moved);
    });
  }

  private take(
    log: ChangeLog,
    common: unknown,
    declared: readonly Edge[],
    isSame: (a: Edge, b: Edge) => boolean,
    nodes: Iterable<string>,
  ): Set<string> {
    const { ids } = log;
    log.ids = new Set();
    if ((log.common ??= common) !== common) for (const id of this.ids()) ids.add(id);
    if (declared !== log.declared) {
      const gone = new Map(log.declared.map((edge) => [edge.id, edge]));
      for (const edge of declared) {
        const known = gone.get(edge.id);
        if (!known || !isSame(known, edge)) ids.add(edge.id);
        gone.delete(edge.id);
      }
      for (const id of gone.keys()) ids.add(id);
    }
    log.common = common;
    log.declared = declared;
    for (const node of nodes) {
      for (const index of [this.index, this.declared.index()]) for (const id of index.edgesAt(node)) ids.add(id);
    }
    return ids;
  }

  override connectArray(source: ArraySource<Edge>): ArrayBinding {
    return this.link.connect(source);
  }

  override attach(source: EntitySource<Edge>): Unregister {
    const { id } = untracked(source.read);
    // Not whether the id is taken: that would go through all declared edges, for each one that comes.
    this.problems.suspect(id);
    const detach = this.declared.attach(source);
    return () => {
      detach();
      this.facts.delete(id);
    };
  }

  /** Forgets the edges of a flow that ends. The ones of directives go with the directives. */
  reset(): void {
    this.link.reset();
    this.problems.clear();
    this.fill([]);
  }

  /** Makes these the edges of the array and writes what differs. The only place where they change. */
  private fill(edges: readonly Edge[]): void {
    const before = untracked(this.array);
    if (sameItems(before, edges)) return;
    if (sameItems(before, edges, sameId)) {
      let moved = false;
      for (const [index, edge] of edges.entries()) moved = this.write(edge.id, before[index], edge) || moved;
      this.array.set(edges);
      if (moved) bump(this.writes);
      return;
    }
    const known = new Map(before.map((edge) => [edge.id, edge]));
    const after = this.unique(edges);
    const ids = after.map(({ id }) => id);
    const present = new Set(ids);
    let moved = false;
    for (const edge of before) if (!present.has(edge.id)) moved = this.write(edge.id, edge, undefined) || moved;
    for (const edge of after) moved = this.write(edge.id, known.get(edge.id), edge) || moved;
    const staying = before.flatMap(({ id }) => (present.has(id) ? [id] : []));
    if (
      !sameItems(
        staying,
        ids.filter((id) => known.has(id)),
      )
    ) {
      this.index.reorder();
      bump(this.selectionVersion);
    }
    this.arrayIds.set(ids);
    this.array.set(after);
    if (moved) bump(this.writes);
  }

  /** Writes one edge and the indexes. Returns whether its ends have changed. */
  private write(id: string, before: Edge | undefined, after: Edge | undefined): boolean {
    if (before === after) return false;
    // What a draft changes is taken back.
    if (!this.drafting) {
      if (this.looks.ids.size === 0) bump(this.looked);
      this.looks.ids.add(id);
    }
    this.index.write(before, after);
    if (after?.selected !== before?.selected) {
      if (after?.selected) this.selected.add(id);
      else this.selected.delete(id);
      bump(this.selectionVersion);
    }
    if (!before || before.markerStart !== after?.markerStart || before.markerEnd !== after?.markerEnd || !after) {
      bump(this.markerVersion);
    }
    const cell = this.cells.get(id);
    if (!after) {
      this.cells.delete(id);
      this.facts.delete(id);
      // Its readers look for the id again.
      cell?.set(undefined);
    } else if (cell) cell.set(after);
    else this.cells.set(id, new Cell<Edge | undefined>(after));
    const moved = !before || !after || !sameEnds(before, after);
    if (moved) {
      this.ends.ids.add(id);
      this.layerEnds?.ids.add(id);
    }
    return moved;
  }

  /** Hands changes to the directives that define the edges. */
  private writeDeclared(changes: readonly EdgeChange[]): void {
    for (const id of new Set(changes.map((change) => change.id))) {
      const source = untracked(() => this.declared.source(id));
      const edge = source && untracked(source.read);
      const [next] = edge
        ? applyEdgeChanges(
            [edge],
            changes.filter((change) => change.id === id && change.type !== 'add'),
          )
        : [];
      if (next) source?.write(next);
    }
  }

  /** Writes the change of one edge as a transaction. */
  private change(id: string, changeOf: (edge: Edge) => EdgeChange | undefined): void {
    this.link.arrive();
    const edge = untracked(() => this.raw(id));
    const change = edge && changeOf(edge);
    if (change) this.transactions().commit({ edgeChanges: [change] });
  }

  /** The edge as the application has it. */
  private raw(id: string): Edge | undefined {
    const cell = this.cells.get(id);
    if (cell) return cell.get();
    // An array may bring it.
    this.arrayIds();
    return this.declared.edge(id);
  }

  /** The place for what follows from an edge. A reader of one that is not there hears when it comes. */
  private factsOf(id: string): EdgeFacts | undefined {
    let facts = this.facts.get(id);
    if (facts) return facts;
    if (!untracked(() => this.raw(id))) {
      this.raw(id);
      return undefined;
    }
    facts = {};
    this.facts.set(id, facts);
    return facts;
  }

  private endpointsNow(id: string, facts: EdgeFacts): EdgeEndpoints | undefined {
    const edge = this.raw(id);
    if (!edge) return undefined;
    const { endpoints, code } = this.resolve(edge);
    if (code !== undefined || (ngDevMode && !endpoints && this.missingNode(edge))) this.problems.suspect(id);
    // The object stays the same as long as its content does.
    if (!endpoints || !facts.known || !shallowEqual(endpoints, facts.known)) facts.known = endpoints ?? undefined;
    return facts.known;
  }

  private zIndexNow(id: string): number {
    const { source = '', target = '', selected = false, zIndex = 0 } = this.edge(id) ?? {};
    const { zIndexMode, elevateOnSelect } = this.stacking();
    // The nodes are not asked when they do not count.
    if (zIndexMode === 'manual') return zIndex;
    const sourceNode = this.stackedNode(source, elevateOnSelect);
    const targetNode = this.stackedNode(target, elevateOnSelect);
    if (!sourceNode || !targetNode) return zIndex;
    return getElevatedEdgeZIndex({ sourceNode, targetNode, selected, zIndex, elevateOnSelect, zIndexMode });
  }

  private resolve(edge: Edge): EdgeEndpointsResult {
    // First what is missing until the nodes are measured.
    const from = this.nodes.handles(edge.source);
    const to = this.nodes.handles(edge.target);
    if (!from || !to) return { endpoints: null };
    const source = this.nodes.geometry(edge.source);
    const target = this.nodes.geometry(edge.target);
    if (!source || !target) return { endpoints: null };
    return resolveEdgeEndpoints(edge, source, target, { source: from, target: to }, this.connectionMode());
  }

  /** The end of an edge whose node does not exist. */
  private missingNode(edge: Edge): 'source' | 'target' | undefined {
    if (!this.nodes.node(edge.source)) return 'source';
    return this.nodes.node(edge.target) ? undefined : 'target';
  }

  private isAtHidden(id: string): boolean {
    const edge = this.raw(id);
    if (!edge) return false;
    return this.nodes.node(edge.source)?.hidden === true || this.nodes.node(edge.target)?.hidden === true;
  }

  private problemOf(id: string): EdgeProblem | undefined {
    return untracked(() => {
      if (this.declared.rejected().includes(id)) return { code: '102', message: errorMessages.error102('edge', id) };
      const edge = this.raw(id);
      if (!edge || this.isAtHidden(id)) return undefined;
      const result = this.resolve(edge);
      if (result.code !== undefined) {
        const { sourceHandle = null, targetHandle = null } = edge;
        return { code: '008', message: errorMessages.error008(result.handleType, { id, sourceHandle, targetHandle }) };
      }
      const end = ngDevMode ? this.missingNode(edge) : undefined;
      return end && { code: 'missing-node', message: `The ${end} node "${edge[end]}" of edge "${id}" does not exist.` };
    });
  }

  private readonly stacking = computed(() => ({
    zIndexMode: this.options.get('zIndexMode')(),
    elevateOnSelect: this.options.get('elevateEdgesOnSelect')(),
  }));

  /** What the stacking order of an edge depends on at one of its nodes. A copy of the node would cost every edge two. */
  private stackedNode(id: string, elevateOnSelect: boolean): EdgeZIndexNode | undefined {
    const node = this.nodes.node(id);
    if (!node) return undefined;
    const { parentId = '', selected = false } = node;
    // The order of any other node does not count, and following it would cost every edge.
    const internals = parentId || (elevateOnSelect && selected) ? this.nodes.geometry(id) : { z: 0 };
    return internals && { parentId, selected, internals };
  }

  private connectionsAt(place: ConnectionPlace, { nodeId, type, handleId }: NodeConnectionsQuery): NodeConnection[] {
    place.version();
    const ids = [...this.index.edgesAt(nodeId), ...this.declared.index().edgesAt(nodeId)];
    const edges = this.inOrder(ids).flatMap((id) => untracked(() => this.raw(id)) ?? []);
    const lookup = new Map<string, ReadonlyMap<string, NodeConnection>>();
    updateConnectionLookup(lookup, edges);
    return [...(lookup.get(getConnectionLookupKey(nodeId, type, handleId))?.values() ?? [])];
  }

  /** Ids in the order of the list. Follows nothing: whoever changes the order says so to the readers. */
  private inOrder(ids: Iterable<string>): string[] {
    const list = [...ids];
    if (list.length < 2) return list;
    const positions = untracked(this.positions);
    return list.sort((a, b) => (positions.get(a) ?? 0) - (positions.get(b) ?? 0));
  }

  /** Each id once: the last edge in the place of the first, as upstream looks them up. */
  private unique(edges: readonly Edge[]): readonly Edge[] {
    const byId = new Map(edges.map((edge) => [edge.id, edge]));
    if (byId.size === edges.length) return edges;
    const seen = new Set<string>();
    for (const { id } of edges) {
      if (seen.has(id)) this.problems.report({ code: '101', message: errorMessages.error101('edge', id) });
      seen.add(id);
    }
    return [...byId.values()];
  }

  /** The nodes with an edge whose geometry or handles are others than the last time. */
  private changedNodes(): string[] {
    const nodesEpoch = this.nodes.geometryEpoch();
    if (nodesEpoch === this.marks.epoch) return [];
    const nodes = new Map<string, NodeMark>();
    const changed: string[] = [];
    for (const index of [this.index, this.declared.index()]) {
      for (const id of index.nodeIds()) {
        const mark = { geometry: this.nodes.geometry(id), handles: this.nodes.handles(id) };
        if (!shallowEqual(mark, this.marks.nodes.get(id))) changed.push(id);
        nodes.set(id, mark);
      }
    }
    this.marks = { epoch: nodesEpoch, nodes };
    return changed;
  }
}

const sameId = (a: Edge, b: Edge): boolean => a.id === b.id;

function bump(version: WritableSignal<number>): void {
  version.set(untracked(version) + 1);
}
