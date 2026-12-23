import type { ConnectionMode, HandleBounds, InternalNode, Rect, Transform, XYPosition } from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-024');

/** One entry of a spatial index. */
export type SpatialEntry<T> = Readonly<{ id: string; rect: Readonly<Rect>; value: T }>;

/** Answers "what is here?". */
export type SpatialIndex<T> = {
  /** Adds an entry. */
  insert: (entry: SpatialEntry<T>) => void;
  /** Replaces the entry with the same id. */
  update: (entry: SpatialEntry<T>) => void;
  /** Removes an entry. */
  remove: (id: string) => void;
  /** Removes every entry. */
  clear: () => void;
  /** Adds many entries. */
  load: (entries: Iterable<SpatialEntry<T>>) => void;
  /** The entries in a rectangle: touching it when `partially`, otherwise inside it. */
  search: (rect: Rect, partially?: boolean) => SpatialEntry<T>[];
  /** The entries under a point. */
  at: (point: XYPosition) => SpatialEntry<T>[];
  /** The nearest entry within a radius. */
  nearest: (point: XYPosition, radius: number) => SpatialEntry<T> | undefined;
};

/** The reference index: a linear scan. */
export class LinearIndex<T> implements SpatialIndex<T> {
  /** {@inheritDoc SpatialIndex.insert} */
  readonly insert: SpatialIndex<T>['insert'] = todo;
  /** {@inheritDoc SpatialIndex.update} */
  readonly update: SpatialIndex<T>['update'] = todo;
  /** {@inheritDoc SpatialIndex.remove} */
  readonly remove: SpatialIndex<T>['remove'] = todo;
  /** {@inheritDoc SpatialIndex.clear} */
  readonly clear: SpatialIndex<T>['clear'] = todo;
  /** {@inheritDoc SpatialIndex.load} */
  readonly load: SpatialIndex<T>['load'] = todo;
  /** {@inheritDoc SpatialIndex.search} */
  readonly search: SpatialIndex<T>['search'] = todo;
  /** {@inheritDoc SpatialIndex.at} */
  readonly at: SpatialIndex<T>['at'] = todo;
  /** {@inheritDoc SpatialIndex.nearest} */
  readonly nearest: SpatialIndex<T>['nearest'] = todo;
}

/** The default index: a uniform grid. */
export class GridIndex<T> implements SpatialIndex<T> {
  /** {@inheritDoc SpatialIndex.insert} */
  readonly insert: SpatialIndex<T>['insert'] = todo;
  /** {@inheritDoc SpatialIndex.update} */
  readonly update: SpatialIndex<T>['update'] = todo;
  /** {@inheritDoc SpatialIndex.remove} */
  readonly remove: SpatialIndex<T>['remove'] = todo;
  /** {@inheritDoc SpatialIndex.clear} */
  readonly clear: SpatialIndex<T>['clear'] = todo;
  /** {@inheritDoc SpatialIndex.load} */
  readonly load: SpatialIndex<T>['load'] = todo;
  /** {@inheritDoc SpatialIndex.search} */
  readonly search: SpatialIndex<T>['search'] = todo;
  /** {@inheritDoc SpatialIndex.at} */
  readonly at: SpatialIndex<T>['at'] = todo;
  /** {@inheritDoc SpatialIndex.nearest} */
  readonly nearest: SpatialIndex<T>['nearest'] = todo;
}

/** The nodes visible in a viewport. */
export const getNodesInViewport: (
  index: SpatialIndex<InternalNode>,
  pane: Rect,
  transform: Transform,
) => InternalNode[] = todo;
/** The nodes overlapping a node or a rectangle. */
export const getIntersectingNodes: (
  index: SpatialIndex<InternalNode>,
  target: { id: string } | Rect,
  partially?: boolean,
) => InternalNode[] = todo;
/** Whether a node or rectangle overlaps an area. */
export const isNodeIntersecting: (
  index: SpatialIndex<InternalNode>,
  target: { id: string } | Rect,
  area: Rect,
  partially?: boolean,
) => boolean = todo;
/** The ids of the edges whose bounds touch a rectangle. */
export const getEdgesInRect: (index: SpatialIndex<unknown>, rect: Rect) => string[] = todo;
/** The handle closest to a point. */
export const getClosestHandle: (
  index: SpatialIndex<InternalNode>,
  point: XYPosition,
  radius: number,
  from: Readonly<{ nodeId: string; type: 'source' | 'target'; id?: string | null }>,
  connectionMode: ConnectionMode,
) => HandleBounds | null = todo;
