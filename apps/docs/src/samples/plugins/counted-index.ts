import { LinearIndex, withSpatialIndex, type Rect, type SpatialEntry, type WireloomFeature } from '@wireloom/core';

/** An index that says how often it was searched. A real one replaces every method of `SpatialIndex`. */
class CountedIndex<T> extends LinearIndex<T> {
  constructor(private readonly searched: () => void) {
    super();
  }

  override search(rect: Readonly<Rect>, partially?: boolean, target?: SpatialEntry<T>[]): SpatialEntry<T>[] {
    this.searched();
    return super.search(rect, partially, target);
  }
}

/** The flow asks for an index of its nodes and for others, so this is a function and not an index. */
export const withCountedIndex = (searched: () => void): WireloomFeature =>
  withSpatialIndex(() => new CountedIndex(searched));
