import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  ErrorHandler,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  effect,
  inject,
  untracked,
} from '@angular/core';
import {
  GridIndex,
  getOverlappingArea,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type Rect,
  type Transaction,
  type TransactionChanges,
  type XYPosition,
} from '@wireloom/kernel';
import {
  injectFlowRuntime,
  provideFlowBehavior,
  withEdgePaths,
  type FlowRuntime,
  type WireloomFeature,
} from '@wireloom/primitives';
import type { EdgeRouter, RouteObstacle } from './edge-router';
import { viewAfter, viewOf, type FlowView } from './flow-view';
import { RouteBook, samePoints, type EdgeSpec } from './route-book';
import { isSame } from './shapes';
import { routedEdgePath } from './routed-edge-path';

/** How the routed edges of a flow are drawn beside and across each other. */
export interface EdgeRoutingOptions {
  /**
   * The distance between edges that would run along the same line. They stay closer together where the nodes leave
   * less space. 0 leaves them on top of each other.
   *
   * @default 10
   */
  readonly gap?: number;
  /**
   * The radius of the bridge an edge has where it crosses another one. 0 draws no bridges.
   *
   * @default 5
   */
  readonly bridge?: number;
  /**
   * Which nodes the edges go around, by default all that are visible. It is asked again when the node changes.
   *
   * @param node - the node
   */
  readonly avoid?: (node: Node) => boolean;
}

/** What tells that the flow has changed. */
type Snapshot = readonly unknown[];

/** Leads the edges of one flow. It writes the points of an edge in the transaction that moves its way. */
class FlowRouting {
  private readonly runtime: FlowRuntime = injectFlowRuntime();
  private readonly injector = inject(Injector);
  private readonly errors = inject(ErrorHandler);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = viewOf(this.runtime);
  private readonly book: RouteBook;
  /** Where the nodes are that the book knows of. */
  private readonly places = new Map<string, RouteObstacle>();
  /** Where the transaction that is asked for puts nodes. The spatial service still has them where they were. */
  private readonly moving = new GridIndex<null>();
  /** The edges that may have other points in the flow than in the book. */
  private readonly unsettled = new Set<string>();
  /** The points an application did not take over, and what it has instead. */
  private readonly refused = new Map<
    string,
    { readonly points: unknown; readonly has: readonly XYPosition[] | undefined }
  >();
  /** The edges whose router has not answered yet. */
  private readonly waiting = new Set<string>();
  /** The routers that have thrown. */
  private readonly broken = new Set<EdgeRouter>();
  /** The state the book was last compared with. */
  private known: Snapshot = [];
  /** What the transaction that is on its way will change. */
  private expected: { readonly nodeIds: ReadonlySet<string>; readonly edgeIds: ReadonlySet<string> } | undefined;
  /**
   * Whether that transaction has asked and not been applied. The flow may render in between, with the state as it was
   * before. Until then there is nothing to catch up with; `isLate` says that somebody has tried.
   */
  private isUnderway = false;
  private isLate = false;
  private isWriting = false;
  private isAnswering = false;
  private isDestroyed = false;

  constructor(
    private readonly routers: ReadonlyMap<string, EdgeRouter>,
    private readonly options: EdgeRoutingOptions,
  ) {
    const { transactions, events } = this.runtime;
    const { gap = 10, bridge = 5 } = options;
    this.book = new RouteBook({
      gap,
      bridge,
      obstacle: (id) => this.places.get(id),
      obstaclesIn: (area) => this.obstaclesIn(area),
      onError: (error, router) => {
        // One that fails does so for each edge, and in each frame of a drag.
        if (!this.broken.has(router)) this.errors.handleError(error);
        this.broken.add(router);
      },
    });
    const ends = [
      transactions.intercept((changes, next) => {
        const isOwn = this.isWriting;
        this.isWriting = false;
        next(isOwn ? changes : this.withRoutes(changes));
      }),
      ...(['transaction', 'transactionFrame'] as const).map((name) =>
        events.on(name, (step) => {
          this.compare(step);
        }),
      ),
    ];
    inject(DestroyRef).onDestroy(() => {
      this.isDestroyed = true;
      for (const end of ends) end();
      for (const router of new Set(routers.values())) router.release?.();
    });

    // For what comes without a transaction: an array of the application, handles, options.
    effect(() => {
      const snapshot = this.snapshot();
      if (!this.isReady() || (isSame(this.known, snapshot) && this.unsettled.size === 0)) return;
      const catchUp = (): void => {
        this.catchUp();
      };
      // After the effects of others, such as a layout that is about to move the nodes.
      if (this.isBrowser) afterNextRender(catchUp, { injector: this.injector });
      else untracked(catchUp);
    });
  }

  /** Whether the nodes have sizes. On the server nothing is measured, and the ones the application gives have to do. */
  private isReady(): boolean {
    return !this.isBrowser || this.runtime.nodes.nodesInitialized();
  }

  private snapshot(): Snapshot {
    const { edges, nodes, options } = this.runtime;
    return [edges.geometryEpoch(), edges.list(), nodes.hiddenIds(), options.get('defaultEdgeOptions')()];
  }

  /** Whether a change can have an influence on the way of an edge. */
  private readonly matters = ({ type }: NodeChange | EdgeChange): boolean =>
    type !== 'select' && (type !== 'data' || this.options.avoid !== undefined);

  /** Adds the points of the edges a transaction concerns. */
  private withRoutes(changes: TransactionChanges): TransactionChanges {
    const nodeChanges = changes.nodeChanges.filter(this.matters);
    const edgeChanges = changes.edgeChanges.filter(this.matters);
    const isKnown = isSame(this.known, this.snapshot());
    if (nodeChanges.length === 0 && edgeChanges.length === 0) {
      this.expected = isKnown ? { nodeIds: new Set(), edgeIds: new Set() } : undefined;
      return changes;
    }
    if (!isKnown) this.readAll();
    const after = viewAfter(this.runtime, { nodeChanges, edgeChanges });
    // The book is ahead from here on, and stays so when the application refuses the changes.
    this.known = [];
    this.goUnderway();
    this.read(after, after.nodeIds, after.edgeIds);
    for (const id of after.nodeIds) {
      const rect = this.places.get(id);
      if (rect) this.moving.update({ id, rect, value: null });
    }
    this.route();
    this.moving.clear();
    const updates = this.updates(after);
    this.expected = { nodeIds: after.nodeIds, edgeIds: new Set([...after.edgeIds, ...updates.map(({ id }) => id)]) };
    return updates.length > 0 ? { ...changes, edgeChanges: [...changes.edgeChanges, ...updates] } : changes;
  }

  /** A write is synchronous, so it has been applied or refused in the next microtask. */
  private goUnderway(): void {
    if (this.isUnderway) return;
    this.isUnderway = true;
    queueMicrotask(() => {
      this.isUnderway = false;
      if (this.isLate) this.catchUp();
    });
  }

  /** Looks at what has become of the changes: a handler of the application may have written others. */
  private compare({ nodeChanges, edgeChanges }: Transaction): void {
    const { expected } = this;
    this.expected = undefined;
    this.isUnderway = false;
    if (!expected) return;
    const { nodeIds, edgeIds } = expected;
    const isExpected = (ids: ReadonlySet<string>, change: NodeChange | EdgeChange): boolean =>
      !this.matters(change) || (ids.has(change.id) && (change.type !== 'replace' || change.item.id === change.id));
    const isAsExpected =
      nodeChanges.every((change) => isExpected(nodeIds, change)) &&
      edgeChanges.every((change) => isExpected(edgeIds, change));
    if (!isAsExpected) return;
    this.read(this.state, nodeIds, edgeIds);
    this.updates(this.state);
    this.known = this.snapshot();
  }

  /** Brings the book up to date with the flow, and the flow with the book. */
  private catchUp(): void {
    // The services of the flow are gone with it.
    if (this.isDestroyed) return;
    this.isLate = this.isUnderway;
    if (this.isUnderway) return;
    const { transactions } = this.runtime;
    if (!untracked(() => this.isReady())) return;
    const snapshot = untracked(() => this.snapshot());
    if (!isSame(this.known, snapshot)) this.readAll();
    this.known = snapshot;
    this.route();
    const edgeChanges = this.updates(this.state).filter(({ id }) => this.isWorthOffering(id));
    if (edgeChanges.length === 0) return;
    this.isWriting = true;
    this.expected = { nodeIds: new Set(), edgeIds: new Set(edgeChanges.map(({ id }) => id)) };
    try {
      // Nothing a person would undo. A history leaves out what has the origin of its own steps.
      transactions.commit({ edgeChanges }, { origin: 'history', label: 'route' });
    } finally {
      this.isWriting = false;
    }
  }

  /** Whether an application that writes points of its own has not refused these before. */
  private isWorthOffering(id: string): boolean {
    const points = this.book.points(id);
    const has = this.state.edge(id)?.pathOptions?.points;
    const before = this.refused.get(id);
    const isRefused = before?.points === points && samePoints(before?.has ?? [], has ?? []);
    if (isRefused) this.unsettled.delete(id);
    else this.refused.set(id, { points, has });
    return !isRefused;
  }

  private readAll(): void {
    const { nodes, edges } = this.runtime;
    untracked(() => {
      this.read(
        this.state,
        new Set([...this.places.keys(), ...nodes.ids()]),
        new Set([...this.book.ids(), ...edges.ids()]),
      );
    });
  }

  private read(view: FlowView, nodeIds: Iterable<string>, edgeIds: Iterable<string>): void {
    for (const id of nodeIds) {
      const before = this.places.get(id);
      const after = this.obstacleOf(view, id);
      if (before && after && isSame(before, after)) continue;
      if (before) this.book.touch(before);
      if (after) {
        this.book.touch(after);
        this.places.set(id, after);
      } else this.places.delete(id);
    }
    for (const id of edgeIds) {
      this.book.set(id, this.specOf(view, id));
      this.unsettled.add(id);
    }
  }

  private obstacleOf(view: FlowView, id: string): RouteObstacle | undefined {
    const node = view.node(id);
    const geometry = node && !node.hidden && this.options.avoid?.(node) !== false ? view.geometry(id) : undefined;
    if (!geometry) return undefined;
    const { width, height } = geometry.dimensions;
    return width > 0 && height > 0 ? { id, ...positionOf(geometry.positionAbsolute), width, height } : undefined;
  }

  private specOf(view: FlowView, id: string): EdgeSpec | undefined {
    const edge = view.edge(id);
    const router = edge?.type === undefined || edge.hidden ? undefined : this.routers.get(edge.type);
    if (!edge || !router || (router.worker && !this.isBrowser)) return undefined;
    const { source, target } = edge;
    if (view.node(source)?.hidden || view.node(target)?.hidden) return undefined;
    const ends = view.ends(id);
    return ends && { source, target, ends, router, passes: groupsAround(view, edge) };
  }

  private obstaclesIn(area: Readonly<Rect>): RouteObstacle[] {
    const moving = this.moving.search(area, true).map(({ id }) => id);
    const ids = new Set([...this.runtime.spatial.nodesIn(area, true), ...moving]);
    return [...ids].flatMap((id) => {
      const place = this.places.get(id);
      // The service names a node that is dragged for every area.
      return place && getOverlappingArea(place, area) > 0 ? [place] : [];
    });
  }

  /** Asks the routers of the edges that need a way. */
  private route(): void {
    const { book, waiting } = this;
    untracked(() => {
      for (const id of [...book.due]) {
        if (waiting.has(id)) continue;
        const answer = book.ask(id);
        if (!(answer instanceof Promise)) {
          if (answer) book.answered(id, answer);
          continue;
        }
        waiting.add(id);
        void answer.then((late) => {
          waiting.delete(id);
          book.answered(id, late);
          this.answerLater();
        });
      }
      for (const id of waiting) book.follow(id);
      for (const id of book.settle()) this.unsettled.add(id);
    });
  }

  /** Writes answers that come together in one transaction. */
  private answerLater(): void {
    if (this.isAnswering) return;
    this.isAnswering = true;
    queueMicrotask(() => {
      this.isAnswering = false;
      this.catchUp();
    });
  }

  /** The changes that give the edges the points of the book. */
  private updates(view: FlowView): EdgeChange[] {
    return [...this.unsettled].flatMap((id): EdgeChange[] => {
      const edge = view.edge(id);
      const points = this.book.points(id);
      const has = edge?.pathOptions?.points;
      if (!edge || !points || (has && samePoints(has, points))) {
        this.unsettled.delete(id);
        this.refused.delete(id);
        return [];
      }
      return [{ id, type: 'update', item: { pathOptions: { ...edge.pathOptions, points } } }];
    });
  }
}

const positionOf = ({ x, y }: Readonly<XYPosition>): XYPosition => ({ x, y });

/** The groups the two nodes of an edge are in. */
function groupsAround(view: FlowView, { source, target }: Edge): string[] {
  const groups = new Set<string>();
  for (const id of [source, target]) {
    for (let up = view.node(id)?.parentId; up !== undefined && !groups.has(up); up = view.node(up)?.parentId) {
      groups.add(up);
    }
  }
  return [...groups];
}

/**
 * Leads edges with a router. An edge takes part when its `type` is one of the names given here.
 *
 * The router finds the way of an edge around the nodes. Then edges that would run along the same line are drawn side
 * by side, and an edge that crosses another one gets a bridge. The points are written to `pathOptions.points` in the
 * transaction that moves a node, so they are undone together, and only the edges near the node are routed again.
 *
 * Name all routers of a flow in one call: edges of another call are neither kept apart from these nor bridged.
 *
 * @param types - the routers by edge type
 * @param options - how the edges are drawn beside and across each other
 *
 * @example
 * ```ts
 * providers: [provideWireloom(withEdgeRouting({ routed: orthogonalRouter() }))]
 * // { id: 'e', source: 'a', target: 'b', type: 'routed' }
 * ```
 */
export function withEdgeRouting(
  types: Readonly<Record<string, EdgeRouter>>,
  options: EdgeRoutingOptions = {},
): WireloomFeature {
  const routers = new Map(Object.entries(types));
  const paths = Object.fromEntries(Array.from(routers.keys(), (type) => [type, routedEdgePath]));
  return {
    providers: [
      withEdgePaths(paths).providers,
      provideFlowBehavior(() => {
        new FlowRouting(routers, options);
      }),
    ],
  };
}
