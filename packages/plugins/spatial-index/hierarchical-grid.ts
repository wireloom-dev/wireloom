import type { Box, SpatialEntry, SpatialIndex } from '@wireloom/kernel';
import { EntryIndex, meets, type Item } from './entry-index';

/** Columns and rows go from minus to plus this number, so that a cell is a small integer, the fastest key of a map. */
const LIMIT = 2 ** 14;
/** The cells of the finest grid are two to the power of this wide. */
const FINEST = 5;

interface GridItem<T> extends Item<T> {
  /** Its grid, as the power of two that a cell is wide. */
  level: number;
  /** Its cell. The items of a cell are a list, so that a cell costs nothing but its place in the map. */
  key: number;
  next: GridItem<T> | undefined;
  previous: GridItem<T> | undefined;
}

/** One grid: the first item of each cell that is not empty. */
interface Grid<T> {
  readonly cells: Map<number, GridItem<T>>;
  count: number;
}

const keyOf = (column: number, row: number): number => (column + LIMIT) * 2 * LIMIT + row + LIMIT;
const isWithinLimit = (cell: number): boolean => cell >= -LIMIT && cell < LIMIT;

/**
 * Grids of cells that double in size. An item is in the one whose cells are just larger than itself, in the cell of
 * its top left corner alone. It reaches into the next column and row at most, so a query looks at one more of each.
 */
export class HierarchicalGrid<T> extends EntryIndex<T, GridItem<T>> {
  private readonly grids = new Map<number, Grid<T>>();

  protected override create(entry: SpatialEntry<T>, order: number): GridItem<T> {
    return {
      entry,
      order,
      isPlaced: false,
      x: 0,
      y: 0,
      x2: 0,
      y2: 0,
      area: 0,
      level: 0,
      key: 0,
      next: undefined,
      previous: undefined,
    };
  }

  protected override place(item: GridItem<T>): void {
    this.locate(item);
    this.link(item);
  }

  protected override displace(item: GridItem<T>): void {
    const { level, key, next, previous } = item;
    const grid = this.grids.get(level);
    if (!grid) return;
    if (next) next.previous = previous;
    if (previous) previous.next = next;
    else if (next) grid.cells.set(key, next);
    else grid.cells.delete(key);
    item.next = undefined;
    item.previous = undefined;
    if (--grid.count === 0) this.grids.delete(level);
  }

  protected override move(item: GridItem<T>): void {
    const { level, key } = item;
    this.locate(item);
    if (item.level === level && item.key === key) return;
    const now = { level: item.level, key: item.key };
    item.level = level;
    item.key = key;
    this.displace(item);
    Object.assign(item, now);
    this.link(item);
  }

  protected override reset(): void {
    this.grids.clear();
  }

  protected override visit(area: Readonly<Box>, found: (item: GridItem<T>) => void): void {
    for (const [level, { cells, count }] of this.grids) {
      const size = 2 ** level;
      const left = Math.max(Math.floor(area.x / size) - 1, -LIMIT);
      const top = Math.max(Math.floor(area.y / size) - 1, -LIMIT);
      const right = Math.min(Math.floor(area.x2 / size), LIMIT - 1);
      const bottom = Math.min(Math.floor(area.y2 / size), LIMIT - 1);
      // Also when an end is no number, because the area or the cell is infinite.
      if (!((right - left + 1) * (bottom - top + 1) <= count)) {
        for (const first of cells.values()) this.follow(first, area, found);
        continue;
      }
      for (let column = left; column <= right; column++) {
        for (let row = top; row <= bottom; row++) {
          this.follow(cells.get(keyOf(column, row)), area, found);
        }
      }
    }
  }

  /** Looks at the items of a cell. */
  protected follow(first: GridItem<T> | undefined, area: Readonly<Box>, found: (item: GridItem<T>) => void): void {
    for (let item = first; item; item = item.next) if (meets(item, area)) found(item);
  }

  /** Finds the grid and the cell of an item. */
  private locate(item: GridItem<T>): void {
    const { x, y, x2, y2 } = item;
    // An item far out is in a coarser grid, whose cells reach that far.
    const farthest = Math.max(Math.abs(x), Math.abs(y), Math.abs(x2), Math.abs(y2));
    let level = Math.max(FINEST, Math.ceil(Math.log2(Math.max(x2 - x, y2 - y, farthest / LIMIT))));
    for (; ; level++) {
      const size = 2 ** level;
      const column = Math.floor(x / size);
      const row = Math.floor(y / size);
      // The corners are rounded numbers, so an item can be a little wider than its width says.
      const isInReach = Math.floor(x2 / size) <= column + 1 && Math.floor(y2 / size) <= row + 1;
      if (!isInReach || !isWithinLimit(column) || !isWithinLimit(row)) continue;
      item.level = level;
      item.key = keyOf(column, row);
      return;
    }
  }

  private link(item: GridItem<T>): void {
    let grid = this.grids.get(item.level);
    if (!grid) this.grids.set(item.level, (grid = { cells: new Map(), count: 0 }));
    const first = grid.cells.get(item.key);
    if (first) first.previous = item;
    item.next = first;
    grid.cells.set(item.key, item);
    grid.count++;
  }
}

/**
 * Grids of several cell sizes, for a graph in which large groups lie over small nodes. Each entry is in the grid of
 * its own size, so a group costs as little as a leaf. Changing an entry is cheap and never makes anything new.
 *
 * @returns an empty index
 * @example
 * ```ts
 * providers: [provideWireloom(withSpatialIndex(hierarchicalGrid))]
 * ```
 */
export function hierarchicalGrid<Value>(): SpatialIndex<Value> {
  return new HierarchicalGrid<Value>();
}
