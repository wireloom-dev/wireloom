import { computed, inject, signal, type Signal } from '@angular/core';
import {
  GridIndex,
  edgePaths,
  getOverlappingArea,
  rectToRendererRect,
  type Edge,
  type HandleBounds,
  type InternalNode,
  type Rect,
  type SpatialEntry,
  type SpatialIndex,
  type XYPosition,
} from '@wireloom/kernel';
import { EdgesState, FlowOptions, NodesState, SpatialService, ViewportState } from '../contracts';
import { EDGE_PATHS, SPATIAL_INDEX_FACTORY } from '../tokens';
import type { EdgePathMap } from '../types';
import { injectExtensions } from '../utils/extensions';
import { EdgePlaces, type EdgePlace } from './edge-entry';
import { handleEntry } from './handle-entry';
import { KeptIndex } from './kept-index';
import { nodeEntry } from './node-entry';

const sameIds = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * The square around a point. It is a little larger than asked for, because a rectangle that only touches
 * another does not overlap it. Who asks measures the distance itself.
 */
const around = ({ x, y }: Readonly<XYPosition>, distance: number): Rect => {
  const reach = distance + 1;
  return { x: x - reach, y: y - reach, width: 2 * reach, height: 2 * reach };
};

/** The ids from the highest to the lowest, given in the order they are drawn. */
const topmostFirst = (ids: readonly string[], z: (id: string) => number): string[] =>
  [...ids].reverse().sort((a, b) => z(b) - z(a));

/**
 * Answers from three indexes: the nodes, their handles, and the boxes of the edges.
 *
 * An index is made by the first question that needs it. Later ones ask the states which nodes and
 * edges have changed since, and replace the entries of those. So there is no effect and no watch
 * per element, and a flow in which nobody asks has no index.
 *
 * What is in view follows the rules of xyflow:
 *
 * - A node is in view when any part of it is. One that has not been measured or is being dragged always is.
 *   Unlike xyflow, a node that a drag only carries along gets an element in view only: the one under the pointer
 *   must stay, and with a thousand others most of a drag was spent on elements that nobody sees.
 * - An edge is in view when the box around its two nodes is. The path does not count: an edge that swings
 *   out of this box is left out while a part of it could still be seen.
 * - Without `onlyRenderVisibleElements` the lists name everything, hidden elements included.
 */
export class DefaultSpatialService extends SpatialService {
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly viewport = inject(ViewportState);
  private readonly options = inject(FlowOptions);
  private readonly culling = this.options.get('onlyRenderVisibleElements');
  private readonly defaultEdgeOptions = this.options.get('defaultEdgeOptions');

  private readonly createIndex = inject(SPATIAL_INDEX_FACTORY, { optional: true }) ?? (<T>() => new GridIndex<T>());
  private readonly places = new EdgePlaces(
    this.nodes,
    this.edges,
    Object.assign({}, edgePaths, ...injectExtensions(EDGE_PATHS)) as EdgePathMap,
  );
  private readonly nodeEntries = new KeptIndex<InternalNode>(this.createIndex, (id) => nodeEntry(this.nodes, id));
  private readonly handleEntries = new KeptIndex<readonly HandleBounds[]>(this.createIndex, (id) =>
    handleEntry(this.nodes, id),
  );
  private readonly edgeEntries = new KeptIndex<EdgePlace>(this.createIndex, (id) =>
    this.places.entry(id, this.lines !== undefined),
  );
  /** What the lines in the index of the edges were made from. Nothing until somebody asks for an edge at a point. */
  private lines: { readonly edges: readonly Edge[]; readonly defaults: Partial<Edge> } | undefined;

  /** The visible part of the flow. */
  private readonly view = computed(() => {
    const { x, y, zoom } = this.viewport.viewport();
    return rectToRendererRect({ x: 0, y: 0, ...this.viewport.size() }, [x, y, zoom]);
  });
  private readonly nodesInView = computed(() => this.nodesIn(this.view(), true), { equal: sameIds });
  private readonly edgesInView = computed(() => this.edgeEntriesIn(this.view()).map(({ id }) => id), {
    equal: sameIds,
  });

  private readonly renderable = computed(() => (this.culling() ? this.nodesInView() : this.nodes.ids()));
  override readonly nodeFilter = signal((ids: Signal<readonly string[]>) => ids());
  override readonly visibleNodeIds = computed(() => this.nodeFilter()(this.renderable));
  override readonly visibleEdgeIds = computed(() => (this.culling() ? this.edgesInView() : this.edges.ids()));

  override get nodeIndex(): SpatialIndex<InternalNode> {
    this.takeChanges();
    return this.nodeEntries.upToDate(this.nodes.ids());
  }

  /**
   * As upstream, a node that has not been measured or is being dragged is in every rectangle. This is
   * `getNodesInViewport` of the kernel without an `InternalNode` for each node it finds.
   */
  override nodesIn(rect: Rect, partially = false): readonly string[] {
    return this.nodeIndex.search(rect, partially).flatMap(({ id }) => (this.nodes.node(id)?.hidden ? [] : [id]));
  }

  override nodesAt(point: Readonly<XYPosition>): readonly string[] {
    const nodes = new Map(
      this.nodeIndex.at(point).flatMap(({ id, value }) => (value.hidden ? [] : [[id, value.internals.z] as const])),
    );
    return topmostFirst([...nodes.keys()], (id) => nodes.get(id) ?? 0);
  }

  /** `x` and `y` of a handle are its centre in flow coordinates, as in the kernel's `getClosestHandle`. */
  override handlesNear(point: Readonly<XYPosition>, radius: number): readonly HandleBounds[] {
    this.takeChanges();
    return this.handleEntries
      .upToDate(this.nodes.ids())
      .search(around(point, radius), true)
      .flatMap(({ value }) =>
        value.map((handle) => ({
          handle,
          distance: Math.sqrt((handle.x - point.x) ** 2 + (handle.y - point.y) ** 2),
        })),
      )
      .filter(({ distance }) => distance <= radius)
      .sort((a, b) => a.distance - b.distance)
      .map(({ handle }) => handle);
  }

  /**
   * The line is the one of the path function the type names. A type without one counts as the default type, and
   * a path with other commands than `M`, `L`, `Q` and `C` is not found.
   */
  override edgesAt(point: Readonly<XYPosition>, tolerance: number): readonly string[] {
    this.followLines(this.edges.list());
    const hits = this.edgeIndex()
      .search(around(point, tolerance), true)
      .filter(({ id, value }) => value.hasPath && this.isShown(id) && this.places.distance(id, point) <= tolerance);
    return topmostFirst(
      hits.map(({ id }) => id),
      (id) => this.edges.zIndex(id),
    );
  }

  /** By the box around the two nodes, as for the edges in view. */
  override edgesIn(rect: Rect): readonly string[] {
    // Takes over an array of the application that nobody has delivered.
    this.edges.list();
    return this.edgeEntriesIn(rect).flatMap(({ id }) => (this.isShown(id) ? [id] : []));
  }

  /** Forgets everything about the flow that ends. */
  reset(): void {
    this.lines = undefined;
    for (const index of [this.nodeEntries, this.handleEntries, this.edgeEntries]) index.reset();
  }

  private edgeEntriesIn(rect: Rect): SpatialEntry<EdgePlace>[] {
    return this.edgeIndex()
      .search(rect, true)
      .filter(({ value }) => getOverlappingArea(rect, value.box) > 0);
  }

  private edgeIndex(): SpatialIndex<EdgePlace> {
    this.takeChanges();
    this.edges.geometryEpoch();
    return this.edgeEntries.upToDate(this.edges.ids());
  }

  private isShown(id: string): boolean {
    return !this.edges.edge(id)?.hidden;
  }

  /** Hands on what has changed since the last question, whoever asked it. A reactive caller follows it. */
  private takeChanges(): void {
    const nodeIds = this.nodes.takeChangedIds();
    this.nodeEntries.mark(nodeIds);
    this.handleEntries.mark(nodeIds);
    this.edgeEntries.mark(this.edges.takeChangedIds(nodeIds));
    this.nodes.geometryEpoch();
  }

  /**
   * The state of the edges does not say when an edge gets another type or other path options, so the edges
   * are compared, once after each write to them.
   */
  private followLines(edges: readonly Edge[]): void {
    const defaults = this.defaultEdgeOptions();
    const { lines } = this;
    if (lines?.edges === edges && lines.defaults === defaults) return;
    this.lines = { edges, defaults };
    const known = new Set(lines?.defaults === defaults ? lines.edges : []);
    this.edgeEntries.mark(edges.flatMap((edge) => (known.has(edge) ? [] : [edge.id])));
  }
}
