import { computed, inject, signal } from '@angular/core';
import {
  ConnectionMode,
  applyEdgeChanges,
  applyNodeChanges,
  defaults,
  getNodesBounds,
  invert,
  orderElements,
  resolveEdgeEndpoints,
  resolveNodeGeometry,
  toInternalNode,
  type CommittedTransaction,
  type Dimensions,
  type Edge,
  type EdgeChange,
  type EdgeEndpoints,
  type InternalNode,
  type Node,
  type NodeChange,
  type NodeConnection,
  type NodeGeometry,
  type NodeHandleBounds,
  type Rect,
  type TransactionChanges,
  type TransactionMeta,
  type Viewport,
  type XYPosition,
} from '@wireloom/kernel';
import {
  EdgesState,
  FlowTransactions,
  NodesState,
  ViewportState,
  type LiveTransaction,
  type NodeMeasurement,
  type ViewportMovement,
} from '../contracts';
import type { ArrayBinding, ArraySource, FlowElements, ListUpdate, NodeConnectionsQuery, Unregister } from '../types';

const listOf = <T>(value: T | readonly T[]): readonly T[] => (Array.isArray(value) ? value : [value]) as readonly T[];
const updated = <T>(list: readonly T[], update: ListUpdate<T>): T[] => [
  ...(typeof update === 'function' ? update([...list]) : update),
];
const noArray: ArrayBinding = { sync: () => undefined, destroy: () => undefined };

/**
 * Nodes in one signal: right, simple and slow. Writes are applied at once, without transactions,
 * so a test sets a graph up with `setNodes` and reads what the service under test did to it.
 */
export class FakeNodesState extends NodesState {
  private readonly nodes = signal<readonly Node[]>([]);
  private readonly measurements = signal<ReadonlyMap<string, NodeMeasurement>>(new Map());
  private readonly epoch = signal(0);
  private changed = new Set<string>();

  override readonly ids = computed(() => this.nodes().map((node) => node.id));
  override readonly selectedIds = computed(() => this.nodes().flatMap((node) => (node.selected ? [node.id] : [])));
  override readonly hiddenIds = computed(() => this.nodes().flatMap((node) => (node.hidden ? [node.id] : [])));
  override readonly nodesInitialized = computed(
    () =>
      this.nodes().length > 0 &&
      this.nodes().every((node) => node.hidden === true || this.measured(node.id) !== undefined),
  );
  /** True, because the fakes keep what is added. */
  override readonly arrayConnected = signal(true);
  override readonly geometryEpoch = this.epoch.asReadonly();
  override readonly writeEpoch = this.geometryEpoch;

  override node(id: string): Node | undefined {
    return this.nodes().find((node) => node.id === id);
  }
  override geometry(id: string): NodeGeometry | undefined {
    const node = this.node(id);
    if (!node) return undefined;
    const measured = this.measured(id);
    return resolveNodeGeometry(
      measured ? { ...node, measured } : node,
      node.parentId === undefined ? undefined : this.geometry(node.parentId),
      {
        nodeOrigin: defaults.nodeOrigin,
        nodeExtent: defaults.nodeExtent,
        elevateNodesOnSelect: defaults.elevateNodesOnSelect,
        zIndexMode: defaults.zIndexMode,
        isParent: this.children(id).length > 0,
      },
    );
  }
  override handles(id: string): NodeHandleBounds | undefined {
    const measured = this.measurements().get(id)?.handles;
    if (measured) return measured;
    const handles = this.node(id)?.handles?.map((handle) => ({
      ...handle,
      id: handle.id ?? null,
      nodeId: id,
      width: handle.width ?? 1,
      height: handle.height ?? 1,
    }));
    return (
      handles && {
        source: handles.filter((handle) => handle.type === 'source'),
        target: handles.filter((handle) => handle.type === 'target'),
      }
    );
  }
  override measured(id: string): Dimensions | undefined {
    const known = this.measurements().get(id)?.dimensions;
    const { width, height } = this.node(id) ?? {};
    return known ?? (width !== undefined && height !== undefined ? { width, height } : undefined);
  }
  override children(id: string): readonly string[] {
    return this.nodes().flatMap((node) => (node.parentId === id ? [node.id] : []));
  }
  override internalNode(id: string): InternalNode | undefined {
    const node = this.node(id);
    const geometry = this.geometry(id);
    const measured = this.measured(id);
    return node && geometry && toInternalNode(measured ? { ...node, measured } : node, geometry, this.handles(id));
  }
  override list(): readonly Node[] {
    return this.nodes();
  }
  override lookup(): ReadonlyMap<string, InternalNode> {
    return new Map(
      this.ids().flatMap((id) => {
        const node = this.internalNode(id);
        return node ? [[id, node] as const] : [];
      }),
    );
  }
  override setNodes(nodes: ListUpdate<Node>): void {
    this.write(updated(this.nodes(), nodes));
  }
  override addNodes(nodes: Node | readonly Node[]): void {
    this.write([...this.nodes(), ...listOf(nodes)]);
  }
  override updateNode(id: string, update: Partial<Node> | ((node: Node) => Partial<Node>)): void {
    this.write(
      this.nodes().map((node) =>
        node.id === id ? { ...node, ...(typeof update === 'function' ? update(node) : update) } : node,
      ),
    );
  }
  override updateNodeData(id: string, update: Node['data'] | ((node: Node) => Node['data'])): void {
    this.updateNode(id, (node) => ({
      data: { ...node.data, ...(typeof update === 'function' ? update(node) : update) },
    }));
  }
  override isDeclared(): boolean {
    return false;
  }
  override changeParent(id: string, parentId: string | null): void {
    this.updateNode(id, { parentId: parentId ?? undefined } as Partial<Node>);
  }
  override getNodesBounds(nodes: readonly (Node | InternalNode | string)[]): Rect {
    return getNodesBounds(nodes, { nodeLookup: this.lookup() });
  }
  override apply(changes: readonly NodeChange[], order?: readonly string[]): void {
    const next = applyNodeChanges(this.nodes(), changes);
    this.write(order ? orderElements(next, order) : next);
  }
  override setMeasurements(measurements: readonly NodeMeasurement[]): void {
    this.measurements.update(
      (known) => new Map([...known, ...measurements.map((entry) => [entry.id, entry] as const)]),
    );
    this.touch(measurements.map((entry) => entry.id));
  }
  override draft(): Unregister {
    const before = this.nodes();
    return () => {
      this.write(before);
    };
  }
  override takeChangedIds(): readonly string[] {
    const ids = [...this.changed];
    this.changed = new Set();
    return ids;
  }
  override takeWrites(): ReadonlyMap<string, number> {
    return new Map(this.ids().map((id) => [id, 1]));
  }
  override connectArray(source: ArraySource<Node>): ArrayBinding {
    this.write([...(source.value() ?? source.initial() ?? [])]);
    return noArray;
  }
  override attach(): Unregister {
    return () => undefined;
  }

  private write(nodes: readonly Node[]): void {
    const before = new Map(this.nodes().map((node) => [node.id, node]));
    this.nodes.set(nodes);
    this.touch([
      ...nodes.flatMap((node) => (before.get(node.id) === node ? [] : [node.id])),
      ...[...before.keys()].filter((id) => !this.node(id)),
    ]);
  }
  private touch(ids: readonly string[]): void {
    for (const id of ids) this.changed.add(id);
    if (ids.length > 0) this.epoch.update((epoch) => epoch + 1);
  }
}

/** Edges in one signal, as {@link FakeNodesState}. */
export class FakeEdgesState extends EdgesState {
  private readonly nodes = inject(NodesState);
  private readonly edges = signal<readonly Edge[]>([]);
  private readonly epoch = signal(0);

  override readonly ids = computed(() => this.edges().map((edge) => edge.id));
  override readonly selectedIds = computed(() => this.edges().flatMap((edge) => (edge.selected ? [edge.id] : [])));
  override readonly markers = signal([]).asReadonly();
  /** True, because the fakes keep what is added. */
  override readonly arrayConnected = signal(true);
  override readonly geometryEpoch = computed(() => this.epoch() + this.nodes.geometryEpoch());
  override readonly writeEpoch = this.geometryEpoch;

  override edge(id: string): Edge | undefined {
    return this.edges().find((edge) => edge.id === id);
  }
  override endpoints(id: string): EdgeEndpoints | undefined {
    const edge = this.edge(id);
    const source = edge && this.nodes.geometry(edge.source);
    const target = edge && this.nodes.geometry(edge.target);
    if (!source || !target) return undefined;
    const from = this.nodes.handles(edge.source);
    const to = this.nodes.handles(edge.target);
    const handles = { ...(from && { source: from }), ...(to && { target: to }) };
    return resolveEdgeEndpoints(edge, source, target, handles, ConnectionMode.Strict).endpoints ?? undefined;
  }
  override zIndex(id: string): number {
    return this.edge(id)?.zIndex ?? 0;
  }
  override connections({ nodeId, type, handleId }: NodeConnectionsQuery): readonly NodeConnection[] {
    return this.edges().flatMap((edge) => {
      const { source, target, sourceHandle = null, targetHandle = null, id: edgeId } = edge;
      const from = source === nodeId && type !== 'target' && (handleId === undefined || handleId === sourceHandle);
      const to = target === nodeId && type !== 'source' && (handleId === undefined || handleId === targetHandle);
      return from || to ? [{ source, target, sourceHandle, targetHandle, edgeId }] : [];
    });
  }
  override list(): readonly Edge[] {
    return this.edges();
  }
  override setEdges(edges: ListUpdate<Edge>): void {
    this.write(updated(this.edges(), edges));
  }
  override addEdges(edges: Edge | readonly Edge[]): void {
    this.write([...this.edges(), ...listOf(edges)]);
  }
  override updateEdge(id: string, update: Partial<Edge> | ((edge: Edge) => Partial<Edge>)): void {
    this.write(
      this.edges().map((edge) =>
        edge.id === id ? { ...edge, ...(typeof update === 'function' ? update(edge) : update) } : edge,
      ),
    );
  }
  override updateEdgeData(id: string, update: object | ((edge: Edge) => object)): void {
    this.updateEdge(id, (edge) => ({
      data: { ...edge.data, ...(typeof update === 'function' ? (update as (edge: Edge) => object)(edge) : update) },
    }));
  }
  override apply(changes: readonly EdgeChange[], order?: readonly string[]): void {
    const next = applyEdgeChanges(this.edges(), changes);
    this.write(order ? orderElements(next, order) : next);
  }
  override draft(): Unregister {
    const before = this.edges();
    return () => {
      this.write(before);
    };
  }
  override takeChangedIds(): readonly string[] {
    return this.ids();
  }
  override takeWrites(): readonly string[] {
    return this.ids();
  }
  override connectArray(source: ArraySource<Edge>): ArrayBinding {
    this.write([...(source.value() ?? source.initial() ?? [])]);
    return noArray;
  }
  override attach(): Unregister {
    return () => undefined;
  }

  private write(edges: readonly Edge[]): void {
    this.edges.set(edges);
    this.epoch.update((epoch) => epoch + 1);
  }
}

/** Applies every write at once and remembers it. No interceptor and no guard is asked. */
export class FakeTransactions extends FlowTransactions {
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private open: TransactionMeta | undefined;
  /** Everything that was committed, oldest first. */
  readonly committed: CommittedTransaction[] = [];
  /** The steps of live transactions, oldest first. */
  readonly steps: Partial<TransactionChanges>[] = [];

  override transact<Result>(fn: () => Result, meta: Partial<TransactionMeta> = {}): Result {
    const outer = this.open;
    this.open ??= { origin: 'api', ...meta };
    try {
      return fn();
    } finally {
      this.open = outer;
    }
  }
  override openMeta(): TransactionMeta | undefined {
    return this.open;
  }
  override commit(changes: Partial<TransactionChanges>, meta: Partial<TransactionMeta> = {}): CommittedTransaction {
    const transaction = this.write(changes, this.open ?? { origin: 'api', ...meta });
    this.committed.push(transaction);
    return transaction;
  }
  override begin(meta: Partial<TransactionMeta>): LiveTransaction {
    const live: TransactionMeta = { origin: 'user', ...meta, live: true };
    const done: CommittedTransaction[] = [];
    return {
      meta: live,
      update: (changes) => {
        this.steps.push(changes);
        const step = this.write(changes, live);
        done.push(step);
        return step;
      },
      commit: () => {
        if (done.length === 0) return undefined;
        const undo = [...done].reverse();
        const transaction: CommittedTransaction = {
          meta: live,
          nodeChanges: done.flatMap((step) => step.nodeChanges),
          edgeChanges: done.flatMap((step) => step.edgeChanges),
          inverse: {
            nodeChanges: undo.flatMap((step) => step.inverse.nodeChanges),
            edgeChanges: undo.flatMap((step) => step.inverse.edgeChanges),
          },
        };
        this.committed.push(transaction);
        return transaction;
      },
      rollback: () => {
        for (const step of done.reverse()) this.write(step.inverse, live);
      },
    };
  }
  override isLive(): boolean {
    return false;
  }
  override intercept(): Unregister {
    return () => undefined;
  }
  override guard(): Unregister {
    return () => undefined;
  }
  override canConnect(): boolean {
    return true;
  }
  override beforeConnect<Value>(connection: Value): Value {
    return connection;
  }
  override beforeReconnect(newEdge: Edge): Edge {
    return newEdge;
  }
  override beforeDelete(elements: FlowElements): FlowElements {
    return elements;
  }

  private write(
    { nodeChanges = [], edgeChanges = [], nodeOrder, edgeOrder }: Partial<TransactionChanges>,
    meta: TransactionMeta,
  ): CommittedTransaction {
    const inverse: TransactionChanges = {
      nodeChanges: invert(nodeChanges, this.nodes.list()),
      edgeChanges: invert(edgeChanges, this.edges.list()),
    };
    this.nodes.apply(nodeChanges, nodeOrder);
    this.edges.apply(edgeChanges, edgeOrder);
    return { meta, nodeChanges, edgeChanges, inverse };
  }
}

/** A viewport without limits and without time: every movement is there at once. */
export class FakeViewportState extends ViewportState {
  override readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  override readonly size = signal<Dimensions>({ width: 800, height: 600 });
  override readonly initialized = signal(true);

  override setViewport(viewport: Viewport): Promise<boolean> {
    this.viewport.set(viewport);
    return Promise.resolve(true);
  }
  override zoomBy(factor: number): Promise<boolean> {
    return this.zoomTo(this.viewport().zoom * factor);
  }
  override zoomTo(zoom: number): Promise<boolean> {
    return this.setViewport({ ...this.viewport(), zoom });
  }
  override setCenter(x: number, y: number): Promise<boolean> {
    const { zoom } = this.viewport();
    const { width, height } = this.size();
    return this.setViewport({ x: width / 2 - x * zoom, y: height / 2 - y * zoom, zoom });
  }
  override fitBounds({ x, y, width, height }: Rect): Promise<boolean> {
    return this.setCenter(x + width / 2, y + height / 2);
  }
  override panBy(delta: Readonly<XYPosition>): XYPosition {
    this.viewport.update(({ x, y, zoom }) => ({ x: x + delta.x, y: y + delta.y, zoom }));
    return delta;
  }
  override beginMovement(_event: MouseEvent | null, first?: Viewport): ViewportMovement {
    if (first) this.viewport.set(first);
    return {
      update: (viewport) => {
        this.viewport.set(viewport);
      },
      end: () => undefined,
    };
  }
  override stop(): void {
    return;
  }
  override screenToFlowPosition(point: Readonly<XYPosition>): XYPosition {
    const { x, y, zoom } = this.viewport();
    return { x: (point.x - x) / zoom, y: (point.y - y) / zoom };
  }
  override flowToScreenPosition(point: Readonly<XYPosition>): XYPosition {
    const { x, y, zoom } = this.viewport();
    return { x: point.x * zoom + x, y: point.y * zoom + y };
  }
  override setSize(size: Dimensions): void {
    this.size.set(size);
  }
  override markInitialized(): void {
    this.initialized.set(true);
  }
  override attachElement(): Unregister {
    return () => undefined;
  }
  override connect(): Unregister {
    return () => undefined;
  }
}
