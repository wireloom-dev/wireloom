/* The interface behind "what is here?". It names no property of one kind of index. */
import type { Rect, XYPosition } from '../model/index.js';

/** One entry of a spatial index. An index keeps the object: replace it with `update`, never write into it. */
export type SpatialEntry<T> = Readonly<{
  id: string;
  /** Where it is, in flow coordinates. */
  rect: Readonly<Rect>;
  value: T;
  /** Every `search` returns the entry, wherever it is: its place is not known yet, or it must stay rendered. */
  always?: boolean | undefined;
}>;

/**
 * Answers "what is here?". A mutable structure, unlike the rest of the kernel.
 *
 * Entries have an order: that of a `Map`. Replacing an entry keeps its place, removing it and
 * adding it again moves it to the end. Every query answers in that order, so the same entries and
 * the same query give the same answer in every implementation.
 */
export type SpatialIndex<T> = {
  /** Adds an entry. An entry with the same id is replaced. */
  insert: (entry: SpatialEntry<T>) => void;
  /** Replaces the entry with the same id. An unknown entry is added. */
  update: (entry: SpatialEntry<T>) => void;
  /** Removes an entry. An unknown id is ignored. */
  remove: (id: string) => void;
  /** Removes every entry. */
  clear: () => void;
  /** Adds many entries to those that are there, as `insert` does. */
  load: (entries: Iterable<SpatialEntry<T>>) => void;
  /** The entry with an id. */
  get: (id: string) => SpatialEntry<T> | undefined;
  /** Every entry. */
  entries: () => Iterable<SpatialEntry<T>>;
  /**
   * The entries in a rectangle: overlapping it when `partially`, otherwise completely inside it,
   * which is the default. As in xyflow, areas are compared after rounding up, a shared edge is no
   * overlap, and an entry without an area is in every rectangle.
   *
   * With `target` the answer replaces the content of that array instead of allocating one.
   */
  search: (rect: Readonly<Rect>, partially?: boolean, target?: SpatialEntry<T>[]) => SpatialEntry<T>[];
  /** The entries under a point, their edges included. */
  at: (point: Readonly<XYPosition>) => SpatialEntry<T>[];
  /** The entry nearest to a point, at most `radius` away. Of equally near entries the first one. */
  nearest: (point: Readonly<XYPosition>, radius: number) => SpatialEntry<T> | undefined;
};
