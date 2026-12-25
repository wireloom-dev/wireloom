import { computed, linkedSignal, signal, untracked, type Signal } from '@angular/core';
import {
  applyChangesToMap,
  errorMessages,
  getChildIds,
  getNodeDimensions,
  indexChildren,
  indexRootParents,
  orderElements,
  resolveNodeGeometry,
  toInternalNode,
  updateChildIndex,
  validateGraph,
  type CoordinateExtent,
  type Dimensions,
  type ErrorCode,
  type GraphIssue,
  type InternalNode,
  type Node,
  type NodeChange,
  type NodeGeometry,
  type NodeHandleBounds,
  type NodeOrigin,
  type ZIndexMode,
} from '@wireloom/kernel';
import type { NodeMeasurement } from '../../contracts';
import type { EntitySource, Unregister } from '../../types';
import { sameItems, sameSize } from '../../utils/equality';
import { isFollowed } from '../../utils/is-followed';
import { shallowEqual } from '../../utils/shallow-equal';
import { sameHandleBounds, toHandleBounds } from './handle-bounds';
import { IdSet } from './ids';
import {
  boundsOf,
  carriedSize,
  createSlot,
  nodeIn,
  sizeAfter,
  sizeOf,
  withSize,
  type Flags,
  type NodeSlot,
  type Place,
} from './node-slot';

/** The options the geometry of a node depends on. */
export interface GeometryOptions {
  readonly nodeOrigin: Signal<NodeOrigin>;
  readonly nodeExtent: Signal<CoordinateExtent>;
  readonly elevateNodesOnSelect: Signal<boolean>;
  readonly zIndexMode: Signal<ZIndexMode>;
}

/** What was there before a draft. An id is noted when the draft first touches it. */
interface Journal {
  readonly slots: Map<
    string,
    { readonly slot: NodeSlot; readonly value: Node | Signal<Node> | undefined; readonly size: Dimensions | undefined }
  >;
  /** The ids that did not exist. */
  readonly absent: Set<string>;
  readonly children: Map<string, ReadonlySet<string> | undefined>;
  readonly order: readonly string[];
  readonly nodes: readonly Node[];
  readonly selected: readonly string[];
  readonly hidden: readonly string[];
}

/** How far a change goes: the node looks different, its edges do as well, or it is somewhere else. */
const enum Reach {
  Look,
  Edges,
  Place,
}

/** What one reader of the changes has not heard of. */
interface ChangeLog {
  /** The least that the reader asks for. */
  readonly least: Reach;
  ids: Map<string, Reach>;
  /** What all nodes have in common, as the reader has last seen it. */
  common?: unknown;
  /** The same for the nodes of directives, whose writes nobody sees. */
  readonly directives: Map<string, { readonly node: Node; readonly size: Dimensions | undefined }>;
}

const NOTHING: readonly never[] = [];
const NO_LOOPS: ReadonlySet<string> = new Set();
const NOWHERE: Place = { parentId: undefined, inParent: false };

/** The fields that decide where a node and its handles are, how large it is, or whether it is in view. */
const geometryFields = [
  'position',
  'width',
  'height',
  'initialWidth',
  'initialHeight',
  'measured',
  'origin',
  'extent',
  'parentId',
  'hidden',
  'handles',
  'dragging',
] as const satisfies readonly (keyof Node)[];

const isParentless = ({ extent, parentId }: Node): boolean => extent === 'parent' && !parentId;

/**
 * The nodes, one signal each, and what follows from them.
 *
 * A node comes from the array or from a directive. For nodes of the array the write path keeps the
 * indexes: a write costs what it touches. The nodes of directives change behind its back, so what
 * is counted over them is computed from one small signal per directive.
 */
export class NodeEntities {
  private readonly slots = new Map<string, NodeSlot>();
  /** Counts the ids that came. Only a read of an unknown id follows it. */
  private readonly arrivals = signal(0);
  /** Whether somebody has asked for an unknown id since the last arrival was told. */
  private awaited = false;
  /** Counts the writes to nodes of the array. */
  private readonly version = signal(0);
  /** Counts what changes a geometry. */
  private readonly moves = signal(0);
  /** Counts the changes to parents of nodes of the array. */
  private readonly hierarchy = signal(0);
  /** The nodes of the array, in order. */
  private readonly order = signal<readonly string[]>(NOTHING, { equal: sameItems });

  private readonly selected = new IdSet();
  private readonly hidden = new IdSet();
  /** The visible nodes of the array without a measurement. */
  private readonly waiting = new Set<string>();
  private readonly waitingCount = signal(0);
  /** The nodes of the array by parent, also below a parent that does not exist. */
  private readonly childIndex = new Map<string, ReadonlySet<string>>();
  /** The nodes of the array that are their own ancestors. Their geometry is the one of a root. */
  private readonly loops = signal(NO_LOOPS, { equal: shallowEqual });

  /** The nodes of the array as one list. {@link stale} says which entries are out of date. */
  private nodes: readonly Node[] = NOTHING;
  private stale = new Set<string>();
  private reshaped = false;
  /** Where each id is in {@link nodes}, made when it is needed. */
  private indexes: Map<string, number> | undefined;

  /** For {@link takeChangedIds} and for {@link takeWrites}. */
  private readonly places: ChangeLog = { least: Reach.Place, ids: new Map(), directives: new Map() };
  private readonly looks: ChangeLog = { least: Reach.Look, ids: new Map(), directives: new Map() };
  /** All logs. The one of an edge layer comes with its first question. */
  private readonly logs = [this.places, this.looks];
  /** Counts how often something came into {@link looks} after it was read. */
  private readonly looked = signal(0);

  /** The directives by id, in the order they came. The first one of an id defines the node. */
  private readonly claims = new Map<string, EntitySource<Node>[]>();
  /** Counts the changes to {@link claims} and to what they define. */
  private readonly claimed = signal(0);

  private journal: Journal | undefined;

  constructor(
    private readonly options: GeometryOptions,
    /** Hears of a problem of the graph. */
    private readonly report: (code: ErrorCode, message: string) => void,
  ) {}

  // The nodes of directives.

  private readonly directiveIds = computed(
    () => {
      this.claimed();
      return this.claims.size === 0
        ? NOTHING
        : [...this.claims.keys()].filter((id) => {
            const slot = this.slots.get(id);
            return slot?.source !== undefined && slot.cell.peek() !== undefined;
          });
    },
    { equal: sameItems },
  );

  private readonly directiveChildren = linkedSignal<
    ReadonlyMap<string, ReadonlySet<string>>,
    ReadonlyMap<string, readonly string[]>
  >({
    source: () => indexChildren(this.directiveIds().map((id) => ({ id, parentId: this.placeOf(id).parentId }))),
    computation: (index, previous) =>
      new Map(
        Array.from(index, ([id, children]) => {
          const before = previous?.value.get(id);
          const now = [...children];
          return [id, before && sameItems(before, now) ? before : now];
        }),
      ),
    equal: shallowEqual,
  });

  private readonly directiveFlags = computed(() => {
    const flags = this.directiveIds().map((id) => ({ id, flags: this.flagsOf(id) }));
    const having = (flag: keyof Flags): string[] => flags.flatMap((entry) => (entry.flags[flag] ? [entry.id] : []));
    return { selected: having('selected'), hidden: having('hidden'), waiting: having('waiting').length };
  });

  /** What is wrong with the parents of nodes of directives. */
  private readonly directiveIssues = computed((): readonly GraphIssue[] => {
    const ids = this.directiveIds().filter((id) => this.placeOf(id).parentId);
    if (ids.length === 0) return NOTHING;
    this.await();
    this.hierarchy();
    return untracked(() => this.parentIssues(ids));
  });

  private readonly directiveLoops = computed(() => loopsIn(this.directiveIssues()), { equal: shallowEqual });

  // Reading.

  readonly ids = computed(() => join(this.order(), this.directiveIds()), { equal: sameItems });
  readonly selectedIds = computed(() => join(this.selected.ids(), this.directiveFlags().selected), {
    equal: sameItems,
  });
  readonly hiddenIds = computed(() => join(this.hidden.ids(), this.directiveFlags().hidden), { equal: sameItems });
  readonly initialized = computed(
    () => this.ids().length > 0 && this.waitingCount() === 0 && this.directiveFlags().waiting === 0,
  );

  /** Counts how often the last node of the array that waited was measured. */
  readonly completions = signal(0);

  private epochs = 0;
  readonly geometryEpoch = computed(() => {
    this.moves();
    this.options.nodeOrigin();
    this.options.nodeExtent();
    this.followDirectives();
    this.epochs += 1;
    return this.epochs;
  });

  /** What the place of every node depends on, beyond the nodes. */
  private readonly placing = computed(() => [this.options.nodeOrigin(), this.options.nodeExtent()]);

  /** What the look of every node depends on, beyond the node itself. One signal, because each costs every node a read. */
  private readonly common = computed(
    () =>
      [
        this.shared(),
        this.shared().options.zIndexMode === 'auto' ? this.rootParents() : undefined,
        // They change when a directive with a parent comes or goes, which is too rare to ask which ones.
        this.directiveChildren(),
      ] as const,
    { equal: sameItems },
  );

  /** Another object after everything {@link takeWrites} has something to say about. */
  readonly writeEpoch = computed(() => {
    this.looked();
    this.common();
    this.followDirectives();
    return {};
  });

  readonly list = computed((): readonly Node[] => {
    this.version();
    const directives = this.directiveIds();
    const nodes = this.arrayNodes();
    return directives.length === 0 ? nodes : [...nodes, ...directives.flatMap((id) => this.node(id) ?? [])];
  });

  /** The numbers that step root parents apart. Read in the mode `auto` only, because it looks at every node. */
  private readonly rootParents = computed(() => {
    this.hierarchy();
    this.directiveChildren();
    return indexRootParents(this.ids().flatMap((id) => nodeIn(this.slots.get(id)) ?? []));
  });

  node(id: string): Node | undefined {
    const slot = this.follow(id);
    const value = slot?.cell.get();
    return typeof value === 'function' ? value() : value;
  }

  isDeclared(id: string): boolean {
    this.claimed();
    return this.slots.get(id)?.source !== undefined;
  }

  geometry(id: string): NodeGeometry | undefined {
    const slot = this.follow(id);
    if (!slot) return undefined;
    if (isFollowed()) slot.geometry ??= computed(() => this.geometryNow(slot));
    return slot.geometry ? slot.geometry() : this.geometryNow(slot);
  }

  measured(id: string): Dimensions | undefined {
    const node = this.node(id);
    return node && (this.size(id) ?? carriedSize(node));
  }

  handles(id: string): NodeHandleBounds | undefined {
    const slot = this.follow(id);
    const measured = slot && boundsOf(slot).get();
    // Before a node is measured somebody asks for every node, and few nodes declare their handles.
    if (!slot || measured || (!isFollowed() && !this.node(id)?.handles)) return measured;
    return (slot.declaredBounds ??= this.declaredBoundsOf(slot))();
  }

  children(id: string): readonly string[] {
    const slot = this.follow(id);
    if (!slot) return NOTHING;
    const own = (slot.children ??= signal<readonly string[]>(getChildIds(id, this.childIndex), { equal: sameItems }))();
    return join(own, this.directiveChildren().get(id) ?? NOTHING);
  }

  internalNode(id: string): InternalNode | undefined {
    const slot = this.follow(id);
    return (
      slot &&
      (slot.internal ??= computed(() => {
        const node = this.node(id);
        const geometry = this.geometry(id);
        if (!node || !geometry) return undefined;
        const view = toInternalNode(node, geometry, this.handles(id));
        const size = this.size(id);
        return size ? { ...view, measured: size } : view;
      }))()
    );
  }

  /** The nodes of the array now, as one list. It costs the nodes that changed since the last call. */
  arrayNodes(): readonly Node[] {
    if (this.reshaped) {
      this.nodes = this.arrayIds().flatMap((id) => nodeIn(this.slots.get(id)) ?? []);
      this.indexes = undefined;
    } else if (this.stale.size > 0) {
      const places = (this.indexes ??= new Map(this.arrayIds().map((id, index) => [id, index])));
      const nodes = [...this.nodes];
      for (const id of this.stale) {
        const index = places.get(id);
        const node = nodeIn(this.slots.get(id));
        if (index !== undefined && node) nodes[index] = node;
      }
      this.nodes = nodes;
    }
    this.reshaped = false;
    this.stale.clear();
    return this.nodes;
  }

  /** The ids of {@link arrayNodes}. */
  arrayIds(): readonly string[] {
    return untracked(this.order);
  }

  // Writing.

  /**
   * Applies changes.
   *
   * @param keepNew - whether an added node stays; not in a flow that only has directives
   * @returns whether the array has to be written back
   */
  apply(changes: readonly NodeChange[], order: readonly string[] | undefined, keepNew: boolean): boolean {
    const before = new Map<string, Node>();
    const added = new Map<string, number | undefined>();
    const renamed = new Map<string, string>();
    for (const change of changes) {
      const node = nodeIn(this.slots.get(change.id));
      if (node) before.set(change.id, node);
      if (change.type === 'add') added.set(change.item.id, change.index);
      if (change.type === 'replace' && change.item.id !== change.id) renamed.set(change.id, change.item.id);
    }
    const after = new Map(before);
    applyChangesToMap(after, changes);

    const batch = new Map<string, Node | undefined>();
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const slot = this.slots.get(id);
      const next = after.get(id);
      if (next === before.get(id)) continue;
      if (slot?.source) this.writeDirective(slot, slot.source, next);
      else if (slot || keepNew || this.journal) batch.set(id, next);
    }

    let ids = this.arrayIds();
    if (before.size > 0 && [...batch.values()].includes(undefined)) {
      ids = ids.flatMap((id) => {
        if (!batch.has(id) || batch.get(id)) return [id];
        const name = renamed.get(id);
        return name !== undefined && batch.get(name) ? [name] : [];
      });
    }
    const arriving = [...added].filter(([id]) => batch.get(id) && !before.has(id));
    if (arriving.length > 0) {
      const next = [...ids];
      for (const [id, index] of arriving) next.splice(index ?? next.length, 0, id);
      ids = next;
    }
    if (order)
      ids = orderElements(
        ids.map((id) => ({ id })),
        order,
      ).map(({ id }) => id);

    const moved = !sameItems(ids, this.arrayIds());
    this.write(batch, ids);
    return moved || batch.size > 0;
  }

  /**
   * Makes the nodes of the array the ones in `next`. An object that is there already is not looked at.
   * With an id that is there twice the last node wins, in the place of the first, as upstream.
   *
   * @param settle - may change a node that is new, given its id
   */
  replaceArray(next: readonly Node[], settle: (id: string, node: Node) => Node): void {
    const nodes = this.arrayNodes();
    const ids = this.arrayIds();
    const batch = new Map<string, Node | undefined>();
    const order: string[] = [];
    const listed = new Set<string>();
    for (const [index, node] of next.entries()) {
      const known = node === nodes[index] ? ids[index] : undefined;
      const id = known ?? node.id;
      if (listed.has(id)) {
        this.report('101', errorMessages.error101('node', id));
      } else {
        listed.add(id);
        order.push(id);
      }
      const slot = this.slots.get(id);
      const settled = known === undefined ? settle(id, node) : node;
      if (known === undefined && (slot?.source || nodeIn(slot) !== settled)) batch.set(id, settled);
      // With an id that is there twice, the one before may have been another object.
      else batch.delete(id);
    }
    if (listed.size !== ids.length || !sameItems(order, ids)) {
      for (const id of ids) if (!listed.has(id)) batch.set(id, undefined);
    }
    this.write(batch, order);
  }

  /** Takes over what the browser measured. Equal values change nothing. */
  measure(measurements: readonly NodeMeasurement[]): void {
    const ready = this.isReady();
    let moved = false;
    for (const { id, dimensions, handles } of measurements) {
      const slot = this.slots.get(id);
      const node = nodeIn(slot);
      if (!slot || !node) continue;
      const size = slot.size?.peek();
      if (dimensions && !sameSize(size, dimensions)) {
        if (!sameSize(getNodeDimensions(withSize(node, size)), dimensions)) {
          moved = true;
          this.log(id, Reach.Place);
        }
        sizeOf(slot).set({ width: dimensions.width, height: dimensions.height });
        if (!slot.source) this.waiting.delete(id);
        this.log(id, Reach.Edges);
      }
      if (handles && !sameHandleBounds(slot.bounds?.peek(), handles)) {
        moved = true;
        boundsOf(slot).set(handles);
        this.log(id, Reach.Place);
      }
    }
    this.publish(ready, moved);
  }

  /** Lets a directive define a node. While the array or another directive does, it waits. */
  attach(source: EntitySource<Node>): Unregister {
    const { id } = untracked(source.read);
    const claims = this.claims.get(id) ?? [];
    this.claims.set(id, [...claims, source]);
    const slot = this.slots.get(id);
    if (!slot) this.define(this.arrive(createSlot(id)), source);
    this.claimed.update(increment);
    let attached = true;
    return () => {
      if (!attached) return;
      attached = false;
      this.detach(id, source);
    };
  }

  /** Reports what is wrong with the nodes of directives. For an effect: what it reads changes with every template. */
  reportDirectives(): void {
    this.claimed();
    const issues = this.directiveIssues();
    const parentless = this.directiveIds().filter((id) => {
      const { parentId, inParent } = this.placeOf(id);
      return inParent && !parentId;
    });
    untracked(() => {
      for (const [id, { length }] of this.claims) {
        if (length > 1 || !this.slots.get(id)?.source) this.report('102', errorMessages.error102('node', id));
      }
      if (parentless.length > 0) this.report('005', errorMessages.error005());
      this.reportIssues(issues);
    });
  }

  /**
   * Starts a draft. What is written until it ends is for readers only.
   *
   * @returns puts back what was there
   */
  draft(): Unregister {
    const journal: Journal = {
      slots: new Map(),
      absent: new Set(),
      children: new Map(),
      order: this.arrayIds(),
      nodes: this.arrayNodes(),
      selected: untracked(this.selected.ids),
      hidden: untracked(this.hidden.ids),
    };
    this.journal = journal;
    return () => {
      if (this.journal !== journal) return;
      const batch = new Map<string, Node | undefined>();
      for (const id of journal.absent) batch.set(id, undefined);
      for (const [id, { slot, value, size }] of journal.slots) {
        slot.size?.set(size);
        if (!slot.source) batch.set(id, value as Node);
        else {
          slot.cell.set(value);
          this.claimed.update(increment);
        }
      }
      this.write(batch, journal.order);
      this.journal = undefined;
      for (const [id, children] of journal.children) {
        if (children) this.childIndex.set(id, children);
        else this.childIndex.delete(id);
        this.slots.get(id)?.children?.set([...(children ?? [])]);
      }
      this.selected.restore(journal.selected);
      this.hidden.restore(journal.hidden);
      // Nobody was told during the draft what there was to draw before it.
      this.looked.update(increment);
      this.nodes = journal.nodes;
      this.indexes = undefined;
      this.reshaped = false;
      this.stale.clear();
    };
  }

  /** The nodes that moved, changed their size, came or went since the last call, with everything below them. */
  takeChangedIds(reader?: 'spatial' | 'layer'): readonly string[] {
    let log: ChangeLog | undefined = this.places;
    if (reader === 'layer' && !(log = this.logs[2])) {
      this.logs.push((log = { ...this.places, ids: new Map(), directives: new Map() }));
    }
    return [...this.take(log, this.placing).keys()];
  }

  /**
   * The nodes that are to be drawn again since the last call, and whether their edges are too. A draft is not drawn:
   * it says nothing.
   */
  takeWrites(): ReadonlyMap<string, number> {
    return this.journal ? new Map<string, number>() : this.take(this.looks, this.common);
  }

  private take(log: ChangeLog, commonOf: Signal<unknown>): ReadonlyMap<string, Reach> {
    const { ids, directives } = log;
    log.ids = new Map();
    untracked(() => {
      const common = commonOf();
      if ((log.common ??= common) !== common) for (const id of this.ids()) ids.set(id, Reach.Place);
      log.common = common;
      for (const id of this.directiveIds()) {
        const slot = this.slots.get(id);
        const node = nodeIn(slot);
        const size = slot?.size?.get();
        const before = directives.get(id);
        const isSized = sameSize(before?.size, size);
        if (!node || (before?.node === node && isSized)) continue;
        directives.set(id, { node, size });
        const reach = before && isSized ? reachOf(before.node, node) : Reach.Place;
        if (reach >= log.least) ids.set(id, furthest(reach, ids.get(id)));
      }
      // A map yields what is added to it during the loop. What is below a node moves and is raised with it.
      for (const [id, reach] of ids) {
        if (reach === Reach.Look) continue;
        for (const child of this.childrenNow(id)) {
          if (ids.get(child)) continue;
          ids.delete(child);
          ids.set(child, reach);
        }
      }
    });
    return ids;
  }

  private log(id: string, reach: Reach): void {
    if (this.looks.ids.size === 0) this.looked.update(increment);
    for (const log of this.logs) {
      // What a draft changes is taken back.
      if (reach < log.least || (this.journal && log === this.looks)) continue;
      log.ids.set(id, furthest(reach, log.ids.get(id)));
    }
  }

  /** The children, also of a node that has gone. Nobody can follow them. */
  private childrenNow(id: string): readonly string[] {
    return join([...(this.childIndex.get(id) ?? NOTHING)], this.directiveChildren().get(id) ?? NOTHING);
  }

  /** The slot of an id. A reader of an unknown one hears when it comes. */
  private follow(id: string): NodeSlot | undefined {
    const slot = this.slots.get(id);
    if (!slot) this.await();
    return slot;
  }

  private size(id: string): Dimensions | undefined {
    const slot = this.follow(id);
    return slot && sizeOf(slot).get();
  }

  /** Makes the reader follow the nodes of directives, whose writes nobody sees. */
  private followDirectives(): void {
    for (const id of this.directiveIds()) {
      this.node(id);
      this.size(id);
    }
  }

  private placeOf(id: string): Place {
    const slot = this.follow(id);
    if (!slot) return NOWHERE;
    slot.place ??= computed(
      () => {
        const node = this.node(id);
        return { parentId: node?.parentId, inParent: node?.extent === 'parent' };
      },
      { equal: shallowEqual },
    );
    return slot.place();
  }

  private flagsOf(id: string): Flags {
    const slot = this.slots.get(id);
    if (!slot) return { selected: false, hidden: false, waiting: false };
    slot.flags ??= computed(
      () => {
        const node = this.node(id);
        const hidden = node?.hidden === true;
        const waiting = node !== undefined && !hidden && this.measured(id) === undefined;
        return { selected: node?.selected === true, hidden, waiting };
      },
      { equal: shallowEqual },
    );
    return slot.flags();
  }

  /** What the geometry of every node depends on. One signal, because each costs every node a link. */
  private readonly shared = computed(() => ({
    options: {
      nodeOrigin: this.options.nodeOrigin(),
      nodeExtent: this.options.nodeExtent(),
      elevateNodesOnSelect: this.options.elevateNodesOnSelect(),
      zIndexMode: this.options.zIndexMode(),
    },
    loops: this.loops(),
    directiveLoops: this.directiveLoops(),
  }));

  /** Works a geometry out, unless nothing it is made of has changed. */
  private geometryNow(slot: NodeSlot): NodeGeometry | undefined {
    const { id, known } = slot;
    const node = this.node(id);
    if (!node) return undefined;
    const { parentId } = node;
    const common = this.common();
    const [{ options, loops, directiveLoops }, rootParents, directiveChildren] = common;
    const isRoot = !parentId || loops.has(id) || directiveLoops.has(id);
    const size = this.size(id);
    const parent = isRoot ? undefined : this.geometry(parentId);
    // For somebody who does not follow it, no signal is made.
    const isParent = isFollowed() ? this.children(id).length > 0 : this.childIndex.has(id) || directiveChildren.has(id);
    if (
      known?.node === node &&
      known.size === size &&
      known.parent === parent &&
      known.isParent === isParent &&
      known.common === common
    ) {
      return known.geometry;
    }
    const geometry = resolveNodeGeometry(withSize(node, size), parent, {
      // Not a spread: it runs for every node, and an object that is made by one is slower to make and to read.
      nodeOrigin: options.nodeOrigin,
      nodeExtent: options.nodeExtent,
      elevateNodesOnSelect: options.elevateNodesOnSelect,
      zIndexMode: options.zIndexMode,
      rootParentIndex: parentId ? undefined : rootParents?.get(id),
      isParent,
      previous: known?.geometry,
    });
    slot.known = { geometry, node, size, parent, isParent, common };
    return geometry;
  }

  /** The handles of the data. They are the same object until the application passes others. */
  private declaredBoundsOf({ id }: NodeSlot): Signal<NodeHandleBounds | undefined> {
    const handles = computed(() => this.node(id)?.handles);
    return computed(() => {
      const declared = handles();
      return declared && toHandleBounds(id, declared);
    });
  }

  /** The one place where a node of the array changes. The indexes follow here, without effects. */
  private write(batch: ReadonlyMap<string, Node | undefined>, order: readonly string[]): void {
    const ready = this.isReady();
    const left: Node[] = [];
    const joined: Node[] = [];
    const hanging = new Set<string>();
    let parentless = false;
    let moved = false;

    for (const [id, next] of batch) {
      let slot = this.slots.get(id);
      const wasDirective = slot?.source !== undefined;
      const before = wasDirective ? undefined : nodeIn(slot);
      this.note(id, slot);
      if (next) {
        slot ??= this.arrive(this.revived(id) ?? createSlot(id));
        if (wasDirective) this.release(slot);
        const size = slot.size?.peek();
        if (size) slot.size?.set(sizeAfter(size, before, next));
        slot.cell.set(next);
      } else if (slot) {
        this.vacate(slot);
      }
      this.selected.put(id, next?.selected === true);
      this.hidden.put(id, next?.hidden === true);
      if (next && !next.hidden && !slot?.size?.peek() && !carriedSize(next)) this.waiting.add(id);
      else this.waiting.delete(id);

      if (!before || !next || before.parentId !== next.parentId) {
        if (before?.parentId) left.push(before);
        if (next?.parentId) {
          joined.push(next);
          hanging.add(id);
        }
        if (!next) for (const child of this.childIndex.get(id) ?? []) hanging.add(child);
      }
      if (next && isParentless(next) && !(before && isParentless(before))) parentless = true;
      const reach = before && next ? reachOf(before, next) : Reach.Place;
      moved ||= reach === Reach.Place;
      this.log(id, reach);
      this.stale.add(id);
    }
    if (left.length > 0 || joined.length > 0) this.rehang(joined, left);
    if (!sameItems(order, this.arrayIds())) {
      this.reshaped = true;
      this.order.set(order);
    }
    if (batch.size > 0 || this.reshaped) this.version.update(increment);
    this.publish(ready, moved);

    if (hanging.size > 0 || untracked(this.loops).size > 0) this.checkParents(hanging);
    if (parentless && !this.journal) this.report('005', errorMessages.error005());
  }

  /** What a write that is done has to tell the signals. */
  private publish(wasReady: boolean, moved: boolean): void {
    this.selected.flush();
    this.hidden.flush();
    this.waitingCount.set(this.waiting.size);
    if (moved) this.moves.update(increment);
    if (!wasReady && !this.journal && this.isReady()) this.completions.update(increment);
  }

  private isReady(): boolean {
    return this.waiting.size === 0 && this.arrayIds().length > 0;
  }

  /** Moves nodes in the index from parent to parent. */
  private rehang(joined: readonly Node[], left: readonly Node[]): void {
    const parents = new Set([...left, ...joined].flatMap(({ parentId }) => parentId ?? []));
    for (const id of parents) {
      if (this.journal && !this.journal.children.has(id)) this.journal.children.set(id, this.childIndex.get(id));
    }
    updateChildIndex(this.childIndex, joined, left);
    for (const id of parents) {
      this.slots.get(id)?.children?.set(getChildIds(id, this.childIndex));
      this.log(id, Reach.Edges);
    }
    this.hierarchy.update(increment);
  }

  /** Looks at the ancestors of nodes that hang somewhere else now, and of those that hung in a circle. */
  private checkParents(ids: Set<string>): void {
    for (const id of untracked(this.loops)) ids.add(id);
    const issues = this.parentIssues(ids);
    this.loops.set(loopsIn(issues));
    if (!this.journal) this.reportIssues(issues);
  }

  private parentIssues(ids: Iterable<string>): GraphIssue[] {
    const family = new Map<string, Node>();
    for (const start of ids) {
      let id: string | undefined = start;
      while (id && !family.has(id)) {
        const node = nodeIn(this.slots.get(id));
        if (!node) break;
        family.set(id, node);
        id = node.parentId;
      }
    }
    // A child before its parent (105) is no problem here, and the family is in no particular order.
    return validateGraph([...family.values()], []).filter(({ code }) => code !== '105');
  }

  private reportIssues(issues: readonly GraphIssue[]): void {
    for (const { code, ids } of issues) {
      const [id = '', parentId = ''] = ids;
      if (code === '103') this.report(code, errorMessages.error103(ids));
      if (code === '104') this.report(code, errorMessages.error104(id, parentId));
    }
  }

  private arrive(slot: NodeSlot): NodeSlot {
    this.slots.set(slot.id, slot);
    // Told once to all who wait, however many nodes come together: each signal write goes through all of them.
    if (this.awaited) this.arrivals.update(increment);
    this.awaited = false;
    return slot;
  }

  private await(): void {
    this.awaited = true;
    this.arrivals();
  }

  /** Empties a slot, or hands it to the directive that has waited for it. */
  private vacate(slot: NodeSlot): void {
    const [waiting] = this.claims.get(slot.id) ?? [];
    if (waiting && !this.journal) {
      this.define(slot, waiting);
      this.claimed.update(increment);
    } else {
      this.slots.delete(slot.id);
      slot.cell.set(undefined);
    }
  }

  private forget(id: string): void {
    for (const { directives } of this.logs) directives.delete(id);
  }

  private define(slot: NodeSlot, source: EntitySource<Node>): void {
    slot.source = source;
    slot.cell.set(source.read);
  }

  /** The array takes a node over from a directive, which waits from now on. */
  private release(slot: NodeSlot): void {
    slot.source = undefined;
    this.forget(slot.id);
    this.claimed.update(increment);
  }

  private detach(id: string, source: EntitySource<Node>): void {
    const claims = (this.claims.get(id) ?? []).filter((other) => other !== source);
    if (claims.length > 0) this.claims.set(id, claims);
    else this.claims.delete(id);
    const slot = this.slots.get(id);
    if (slot?.source === source) {
      const [next] = claims;
      if (next) this.define(slot, next);
      else {
        this.slots.delete(id);
        slot.cell.set(undefined);
      }
      this.forget(id);
      this.log(id, Reach.Place);
      this.moves.update(increment);
    }
    this.claimed.update(increment);
  }

  /** A directive takes the node itself; a draft only shows it. The application removes a directive by its template. */
  private writeDirective(slot: NodeSlot, source: EntitySource<Node>, next: Node | undefined): void {
    if (this.journal) {
      this.note(slot.id, slot);
      slot.cell.set(next);
      this.claimed.update(increment);
    } else if (next) {
      source.write(next);
    }
  }

  private note(id: string, slot: NodeSlot | undefined): void {
    const { journal } = this;
    if (!journal || journal.slots.has(id) || journal.absent.has(id)) return;
    if (slot) journal.slots.set(id, { slot, value: slot.cell.peek(), size: slot.size?.peek() });
    else journal.absent.add(id);
  }

  /** The slot of a node a draft has removed. It knows its measurement, and its views are the same. */
  private revived(id: string): NodeSlot | undefined {
    return this.journal?.slots.get(id)?.slot;
  }
}

const increment = (count: number): number => count + 1;

const join = (a: readonly string[], b: readonly string[]): readonly string[] =>
  b.length === 0 ? a : a.length === 0 ? b : [...a, ...b];

const furthest = (a: Reach, b: Reach = Reach.Look): Reach => (a > b ? a : b);

/** The edges at a node may be above or below others when it is selected. */
const reachOf = (a: Node, b: Node): Reach =>
  geometryFields.some((field) => !Object.is(a[field], b[field]))
    ? Reach.Place
    : a.selected === b.selected
      ? Reach.Look
      : Reach.Edges;

const loopsIn = (issues: readonly GraphIssue[]): ReadonlySet<string> => {
  const ids = issues.flatMap((issue) => (issue.code === '103' ? issue.ids : []));
  return ids.length === 0 ? NO_LOOPS : new Set(ids);
};
