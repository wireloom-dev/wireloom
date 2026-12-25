import {
  DestroyRef,
  Injector,
  assertNotInReactiveContext,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  addChange,
  changeParent,
  dataChange,
  errorMessages,
  getAncestorIds,
  getNodesBounds,
  isNode,
  replaceChange,
  type Dimensions,
  type InternalNode,
  type Node,
  type NodeChange,
  type NodeGeometry,
  type NodeHandleBounds,
  type Rect,
  type TransactionChanges,
} from '@wireloom/kernel';
import {
  FlowClock,
  FlowDiagnostics,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  NodesState,
  type NodeMeasurement,
} from '../../contracts';
import type {
  ArrayBinding,
  ArraySource,
  ElementUpdate,
  EntitySource,
  ListUpdate,
  Unregister,
  UpdateOptions,
} from '../../types';
import { injectLazy } from '../../utils/inject-lazy';
import { WriteBack } from '../../utils/write-back';
import { Lookup } from './lookup';
import { changeBetween, changesBetween, writtenFields } from './node-changes';
import { NodeEntities } from './node-entities';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** An array that is connected, and what is known of it. */
interface Binding {
  readonly source: ArraySource<Node>;
  /** The bound array when it was last looked at. */
  seen: readonly Node[] | undefined;
  /** Whether it has filled the state, so its initial array is not read again. */
  started: boolean;
}

/** The array a binding has to offer that the state does not know yet. Reads signals. */
function offered({ source, seen, started }: Binding): readonly Node[] | undefined {
  const value = source.value();
  if (value !== undefined) return value === seen ? undefined : value;
  return started ? undefined : source.initial();
}

/**
 * The nodes of a flow. {@link NodeEntities} keeps them; this class connects them to the arrays of the
 * application and to the write path.
 *
 * An array is taken over in three places: when it is delivered (`sync`), in one effect, and before a
 * read or a write outside of a reactive context (ADR-0021). The last one is for the methods. The
 * signals, such as `ids`, have an array nobody delivered after the effect, or after any such read.
 */
export class DefaultNodesState extends NodesState {
  private readonly injector = inject(Injector);
  private readonly options = inject(FlowOptions);
  // These use the nodes themselves.
  private readonly transactions = injectLazy(FlowTransactions);
  private readonly diagnostics = injectLazy(FlowDiagnostics);
  private readonly clock = injectLazy(FlowClock);
  private readonly arrays = inject(WriteBack);

  private readonly nodes = new NodeEntities(
    {
      nodeOrigin: this.options.get('nodeOrigin'),
      nodeExtent: this.options.get('nodeExtent'),
      elevateNodesOnSelect: this.options.get('elevateNodesOnSelect'),
      zIndexMode: this.options.get('zIndexMode'),
    },
    (code, message) => {
      this.diagnostics().report(code, message);
    },
  );
  private readonly internals = new Lookup(this.nodes.ids, (id) => this.nodes.internalNode(id));
  private readonly plain = new Lookup(this.nodes.ids, (id) => this.nodes.node(id));

  private readonly bindings = signal<readonly Binding[]>([]);
  /** Another object when an array may have come in. Every read asks, so it has to cost one signal. */
  private readonly offers = computed(() => this.bindings().map(({ source }) => source.value() ?? source.initial()));
  /** The {@link offers} that hold nothing new. */
  private settled: unknown;
  /** The binding that filled the state last. */
  private owner: Binding | undefined;
  /** The array that was written back last. When it comes in again there is nothing to do. */
  private written: readonly Node[] | undefined;
  /** What was changed and the application has not been given. An array that comes in gets it on top. */
  private unwritten: Parameters<NodesState['apply']>[] = [];
  private cancelFrame: Unregister | undefined;
  /** The fields a live transaction has written, by node. */
  private readonly held = new Map<string, Set<string>>();
  private drafting = false;

  override readonly ids = this.nodes.ids;
  override readonly selectedIds = this.nodes.selectedIds;
  override readonly hiddenIds = this.nodes.hiddenIds;
  override readonly nodesInitialized = this.nodes.initialized;
  override readonly arrayConnected = computed(() => this.bindings().length > 0);
  override readonly geometryEpoch = this.nodes.geometryEpoch;
  override readonly writeEpoch = this.nodes.writeEpoch;
  /** Counts how often all nodes of the array have been measured, also when it was never false in between for a reader. */
  readonly completions = this.nodes.completions.asReadonly();

  constructor() {
    super();
    // Only the steps of live transactions come here, so another write to a dragged node holds nothing.
    inject(FlowEvents).on('transactionFrame', ({ nodeChanges }) => {
      for (const change of nodeChanges) {
        if (!this.transactions().isLive(change.id)) continue;
        const fields = this.held.get(change.id) ?? new Set();
        for (const field of writtenFields(change)) fields.add(field);
        this.held.set(change.id, fields);
      }
    });
    inject(DestroyRef).onDestroy(() => this.cancelFrame?.());
  }

  override node(id: string): Node | undefined {
    this.takePending();
    return this.nodes.node(id);
  }
  override geometry(id: string): NodeGeometry | undefined {
    this.takePending();
    return this.nodes.geometry(id);
  }
  override handles(id: string): NodeHandleBounds | undefined {
    this.takePending();
    return this.nodes.handles(id);
  }
  override measured(id: string): Dimensions | undefined {
    this.takePending();
    return this.nodes.measured(id);
  }
  override children(id: string): readonly string[] {
    this.takePending();
    return this.nodes.children(id);
  }
  override internalNode(id: string): InternalNode | undefined {
    this.takePending();
    return this.nodes.internalNode(id);
  }
  override isDeclared(id: string): boolean {
    this.takePending();
    return this.nodes.isDeclared(id);
  }
  override list(): readonly Node[] {
    this.takePending();
    return this.nodes.list();
  }
  override lookup(): ReadonlyMap<string, InternalNode> {
    this.takePending();
    return this.internals;
  }

  override setNodes(nodes: ListUpdate<Node>): void {
    this.arrays.arrive();
    const before = untracked(() => this.list());
    const after = typeof nodes === 'function' ? nodes([...before]) : nodes;
    this.commit(
      changesBetween(before, after, (id) => {
        this.reportDuplicate(id);
      }),
    );
  }

  override addNodes(nodes: Node | readonly Node[]): void {
    const added = new Map<string, Node>();
    for (const node of Array.isArray(nodes) ? (nodes as readonly Node[]) : [nodes as Node]) {
      if (added.has(node.id) || this.current(node.id)) this.reportDuplicate(node.id);
      else added.set(node.id, node);
    }
    this.commit({ nodeChanges: Array.from(added.values(), addChange) });
  }

  override updateNode(id: string, update: ElementUpdate<Node>, { replace = false }: UpdateOptions = {}): void {
    const node = this.current(id);
    if (!node) return;
    const fields = typeof update === 'function' ? update(node) : update;
    // As upstream, half a node cannot replace a whole one.
    if (replace && isNode(fields)) this.commit({ nodeChanges: [{ ...replaceChange<Node>(fields), id }] });
    else this.commitDifference(node, { ...node, ...fields });
  }

  override updateNodeData(
    id: string,
    update: ElementUpdate<Node, Partial<Node['data']>>,
    { replace = false }: UpdateOptions = {},
  ): void {
    const node = this.current(id);
    if (!node) return;
    const data = typeof update === 'function' ? update(node) : update;
    if (replace) {
      this.commit({ nodeChanges: [dataChange(id, data, true)] });
      return;
    }
    const changed = Object.fromEntries(
      Object.entries(data).filter(([key, value]) => !(key in node.data) || !Object.is(node.data[key], value)),
    );
    if (Object.keys(changed).length > 0) this.commit({ nodeChanges: [dataChange(id, changed)] });
  }

  override changeParent(id: string, parentId: string | null): void {
    const node = this.current(id);
    if (!node) {
      this.diagnostics().report('012', errorMessages.error012(id));
      return;
    }
    if (untracked(() => this.isDeclared(id))) {
      if (ngDevMode) {
        this.diagnostics().report(
          'template-node',
          `Node "${id}" is defined in a template, so changeParent() leaves it alone. Set its [parentId] there.`,
        );
      }
      return;
    }
    if (parentId !== null) {
      if (!this.current(parentId)) {
        this.diagnostics().report('104', errorMessages.error104(id, parentId));
        return;
      }
      const above = untracked(() => getAncestorIds(parentId, this.plain));
      if (above.includes(id)) {
        const path = above.slice(0, above.indexOf(id) + 1);
        this.diagnostics().report('103', errorMessages.error103([id, parentId, ...path]));
        return;
      }
    }
    this.commitDifference(
      node,
      untracked(() => changeParent(node, parentId, this.internals, this.options.get('nodeOrigin')())),
    );
  }

  override getNodesBounds(nodes: readonly (Node | InternalNode | string)[]): Rect {
    return getNodesBounds(nodes, { nodeLookup: this.lookup(), nodeOrigin: this.options.get('nodeOrigin')() });
  }

  override apply(changes: readonly NodeChange[], order?: readonly string[]): void {
    untracked(() => {
      this.dropHeld();
      if (changes.length === 0 && !order) {
        this.arrays.write(this.write);
        return;
      }
      const changed = this.nodes.apply(changes, order, this.bindings().length > 0);
      if (!changed || this.drafting) return;
      const transactions = this.transactions();
      const live = changes.length > 0 && changes.every(({ id }) => transactions.isLive(id));
      // The fields of a live transaction are held anyway.
      this.unwritten.push(live ? [[]] : [changes, order]);
      if (live) this.writeBackSoon();
      else this.arrays.write(this.write);
    });
  }

  override draft(): Unregister {
    const end = this.nodes.draft();
    this.drafting = true;
    return () => {
      untracked(end);
      this.drafting = false;
    };
  }

  override setMeasurements(measurements: readonly NodeMeasurement[]): void {
    this.takePending();
    untracked(() => {
      this.nodes.measure(measurements);
    });
  }

  override takeChangedIds(reader?: 'spatial' | 'layer'): readonly string[] {
    this.takePending();
    return this.nodes.takeChangedIds(reader);
  }

  override takeWrites(): ReadonlyMap<string, number> {
    this.takePending();
    return this.nodes.takeWrites();
  }

  override connectArray(source: ArraySource<Node>): ArrayBinding {
    const binding: Binding = { source, seen: undefined, started: false };
    this.bindings.update((bindings) => [...bindings, binding]);
    const unbind = this.arrays.bind(source);
    const sync = (): void => {
      untracked(() => {
        this.take(binding);
      });
    };
    // The one effect that copies state (ADR-0013): it fills a structure by id from an array.
    const follow = effect(
      () => {
        offered(binding);
        sync();
      },
      { injector: this.injector },
    );
    return {
      sync,
      destroy: () => {
        if (!untracked(this.bindings).includes(binding)) return;
        follow.destroy();
        unbind();
        this.bindings.update((bindings) => bindings.filter((other) => other !== binding));
        if (!this.owner || this.owner === binding) this.reset();
      },
    };
  }

  override attach(source: EntitySource<Node>): Unregister {
    return untracked(() => this.nodes.attach(source));
  }

  /** Reports what is wrong with the nodes of directives, for an effect. */
  reportDirectives(): void {
    this.nodes.reportDirectives();
  }

  /** Forgets the nodes of the arrays, for the next flow in this scope. */
  reset(): void {
    untracked(() => {
      this.cancelFrame?.();
      this.cancelFrame = undefined;
      this.unwritten = [];
      this.owner = undefined;
      this.written = undefined;
      this.held.clear();
      this.nodes.replaceArray([], (_, node) => node);
    });
  }

  /** The node for a writer: with what the application has passed, and without following it. */
  private current(id: string): Node | undefined {
    this.arrays.arrive();
    return untracked(() => this.node(id));
  }

  private commit(changes: Partial<TransactionChanges>): void {
    if (changes.nodeChanges?.length || changes.nodeOrder) this.transactions().commit(changes);
  }

  private commitDifference(before: Node, after: Node): void {
    const change = changeBetween(before, after);
    if (change) this.commit({ nodeChanges: [change] });
  }

  private reportDuplicate(id: string): void {
    this.diagnostics().report('101', errorMessages.error101('node', id));
  }

  /**
   * Takes over arrays the application has passed and nobody has delivered. Costs the read of one signal
   * when there are none. A `computed` or a template must not write, so it sees the state as it is.
   */
  private takePending(): void {
    if (this.drafting) return;
    const offers = untracked(this.offers);
    if (offers === this.settled) return;
    for (const binding of untracked(this.bindings)) {
      if (untracked(() => offered(binding)) === undefined) continue;
      try {
        assertNotInReactiveContext(DefaultNodesState);
      } catch {
        return;
      }
      this.take(binding);
    }
    this.settled = offers;
  }

  private take(binding: Binding): void {
    if (this.drafting) return;
    const next = offered(binding);
    if (!next) return;
    binding.seen = binding.source.value();
    binding.started = true;
    this.owner = binding;
    if (next === this.written) return;
    // The application may come back to it later, and then it is news.
    this.written = undefined;
    this.dropHeld();
    let kept = false;
    this.nodes.replaceArray(next, (id, node) => {
      const settled = this.keepHeld(id, node);
      if (settled !== node) kept = true;
      return settled;
    });
    for (const [changes, order] of this.unwritten) this.nodes.apply(changes, order, true);
    if (kept as boolean) {
      this.unwritten.push([[]]);
      this.writeBackSoon();
    }
  }

  /** What the application passes for a node while a live transaction changes it: its object with the fields of the transaction. */
  private keepHeld(id: string, node: Node): Node {
    const fields = this.held.get(id);
    const current = fields && this.nodes.node(id);
    if (!current) return node;
    const now = current as Readonly<Record<string, unknown>>;
    const merged: Record<string, unknown> = { ...node };
    let differs = false;
    for (const field of fields) {
      if (Object.is(merged[field], now[field])) continue;
      differs = true;
      if (field in now) merged[field] = now[field];
      else Reflect.deleteProperty(merged, field);
    }
    return differs ? (merged as Node) : node;
  }

  /** Lets go of nodes no live transaction changes any more. */
  private dropHeld(): void {
    if (this.held.size === 0) return;
    const transactions = this.transactions();
    for (const id of this.held.keys()) if (!transactions.isLive(id)) this.held.delete(id);
  }

  /** While a live transaction runs the array follows once per frame, however many steps there are. */
  private writeBackSoon(): void {
    this.cancelFrame ??= this.clock().frame(() => {
      this.arrays.write(this.write);
    }, this);
  }

  private readonly write = (): void => {
    if (this.unwritten.length === 0) return;
    this.unwritten = [];
    this.cancelFrame?.();
    this.cancelFrame = undefined;
    // A copy: the application may do with its array what it likes.
    const nodes = [...this.nodes.arrayNodes()];
    this.written = nodes;
    for (const { source } of untracked(this.bindings)) {
      // Whoever got it has written again, and that write has brought everybody a newer one.
      if (this.written !== nodes) return;
      source.write(nodes);
    }
  };
}
