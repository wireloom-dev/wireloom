import { getDistanceToRect, rectContainsPoint } from '../geometry/index.js';
import type { Rect, XYPosition } from '../model/index.js';
import { isInside } from './match.js';
import type { SpatialEntry, SpatialIndex } from './spatial.js';

/** Cells have coordinates between minus and plus this number, so two of them fit in one map key. */
const CELL_LIMIT = 2 ** 25;
/** An entry that covers more cells is kept outside the grid and looked at by every query. */
const MAX_CELLS_PER_ENTRY = 64;

/** A block of cells, both ends included. */
type Cells = { left: number; top: number; right: number; bottom: number };

type Item<T> = Cells & {
  entry: SpatialEntry<T>;
  /** The place in the order of the index. */
  readonly order: number;
  /** Whether it is in its cells; otherwise it is loose. */
  placed: boolean;
  /** The last query that met this item: an item in several cells is met several times. */
  query: number;
};

const countCells = ({ left, top, right, bottom }: Cells): number => (right - left + 1) * (bottom - top + 1);
const keyOf = (column: number, row: number): number => column * 2 * CELL_LIMIT + row;

/**
 * Whether the overlap test can only succeed for a rectangle that shares a cell with this one. It
 * also succeeds without any overlap when there is no area.
 */
function hasArea({ width, height }: Readonly<Rect>): boolean {
  const area = width * height;
  return width > 0 && area > 0 && area < Infinity;
}

/**
 * The default index: a uniform grid. A query costs what it touches.
 *
 * The index chooses the size of its cells from the sizes of its entries. It reconsiders the choice
 * once as many entries were added or resized as it holds; moving an entry never looks at another.
 *
 * Entries without an area, entries far larger than the others and entries marked `always` are not
 * in the grid: every query looks at them. Give lines a width, e.g. the interaction width of an edge.
 */
export class GridIndex<T> implements SpatialIndex<T> {
  readonly #items = new Map<string, Item<T>>();
  readonly #cells = new Map<number, Set<Item<T>>>();
  /** The items that are in no cell. */
  readonly #loose = new Set<Item<T>>();
  /** What the running query has met. Kept to save an allocation per query, empty between two. */
  readonly #met: Item<T>[] = [];
  #cellSize = 1;
  #nextOrder = 0;
  #query = 0;
  /** How many entries may still be added or resized before the cell size is reconsidered. */
  #untilTuning = 1;

  /** {@inheritDoc SpatialIndex.insert} */
  insert(entry: SpatialEntry<T>): void {
    this.update(entry);
  }

  /** {@inheritDoc SpatialIndex.update} */
  update(entry: SpatialEntry<T>): void {
    const known = this.#items.get(entry.id);
    if (known) {
      const { rect } = known.entry;
      known.entry = entry;
      this.#move(known);
      if (rect.width === entry.rect.width && rect.height === entry.rect.height) return;
    } else {
      const item = { entry, order: this.#nextOrder++, placed: false, query: 0, left: 0, top: 0, right: 0, bottom: 0 };
      this.#items.set(entry.id, item);
      this.#place(item);
    }
    if (--this.#untilTuning === 0) this.#tune();
  }

  /** {@inheritDoc SpatialIndex.remove} */
  remove(id: string): void {
    const item = this.#items.get(id);
    if (!item) return;
    this.#items.delete(id);
    this.#displace(item);
  }

  /** {@inheritDoc SpatialIndex.clear} */
  clear(): void {
    this.#items.clear();
    this.#cells.clear();
    this.#loose.clear();
    this.#untilTuning = 1;
  }

  /** {@inheritDoc SpatialIndex.load} */
  load(entries: Iterable<SpatialEntry<T>>): void {
    for (const entry of entries) this.update(entry);
  }

  /** {@inheritDoc SpatialIndex.get} */
  get(id: string): SpatialEntry<T> | undefined {
    return this.#items.get(id)?.entry;
  }

  /** {@inheritDoc SpatialIndex.entries} */
  *entries(): Iterable<SpatialEntry<T>> {
    for (const item of this.#items.values()) yield item.entry;
  }

  /** {@inheritDoc SpatialIndex.search} */
  search(rect: Readonly<Rect>, partially = false, target: SpatialEntry<T>[] = []): SpatialEntry<T>[] {
    this.#meet(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
    return this.#take((entry) => isInside(entry, rect, partially), target);
  }

  /** {@inheritDoc SpatialIndex.at} */
  at(point: Readonly<XYPosition>): SpatialEntry<T>[] {
    this.#meet(point.x, point.y, point.x, point.y);
    return this.#take((entry) => rectContainsPoint(entry.rect, point), []);
  }

  /** {@inheritDoc SpatialIndex.nearest} */
  nearest(point: Readonly<XYPosition>, radius: number): SpatialEntry<T> | undefined {
    const { x, y } = point;
    // The distance of an entry is rounded, and so are the sides of this square. The margin is
    // larger than both errors, so no entry within the radius is outside the square.
    const reach = radius + (Math.abs(x) + Math.abs(y) + radius) * 4 * Number.EPSILON;
    this.#meet(x - reach, y - reach, x + reach, y + reach);
    let nearest: Item<T> | undefined;
    let shortest = Infinity;
    for (const item of this.#met) {
      const distance = getDistanceToRect(point, item.entry.rect);
      if (!(distance <= radius) || distance > shortest) continue;
      if (distance < shortest || (nearest && item.order < nearest.order)) {
        nearest = item;
        shortest = distance;
      }
    }
    this.#met.length = 0;
    return nearest?.entry;
  }

  /** Collects every item that can be in the area, each once, in any order. */
  #meet(x: number, y: number, x2: number, y2: number): void {
    const area = this.#cellsOf(x, y, x2, y2);
    // Nothing is outside the limit, and a loop beyond it might not end: there, n + 1 can equal n.
    area.left = Math.max(area.left, -CELL_LIMIT);
    area.top = Math.max(area.top, -CELL_LIMIT);
    area.right = Math.min(area.right, CELL_LIMIT);
    area.bottom = Math.min(area.bottom, CELL_LIMIT);
    const isEmpty = !(area.left <= area.right && area.top <= area.bottom);
    if (!isEmpty && countCells(area) > this.#items.size) {
      for (const item of this.#items.values()) this.#met.push(item);
      return;
    }
    const query = ++this.#query;
    for (const item of this.#loose) this.#met.push(item);
    // One side of an empty block can still be millions of cells long.
    if (isEmpty) return;
    for (let column = area.left; column <= area.right; column++) {
      for (let row = area.top; row <= area.bottom; row++) {
        for (const item of this.#cells.get(keyOf(column, row)) ?? []) {
          if (item.query === query) continue;
          item.query = query;
          this.#met.push(item);
        }
      }
    }
  }

  /** Moves the entries that pass the test from the collected items to `target`, in the order of the index. */
  #take(test: (entry: SpatialEntry<T>) => boolean, target: SpatialEntry<T>[]): SpatialEntry<T>[] {
    const met = this.#met;
    let count = 0;
    for (const item of met) if (test(item.entry)) met[count++] = item;
    met.length = count;
    met.sort((a, b) => a.order - b.order);
    target.length = 0;
    for (const item of met) target.push(item.entry);
    met.length = 0;
    return target;
  }

  #cellsOf(x: number, y: number, x2: number, y2: number): Cells {
    return {
      left: Math.floor(x / this.#cellSize),
      top: Math.floor(y / this.#cellSize),
      right: Math.floor(x2 / this.#cellSize),
      bottom: Math.floor(y2 / this.#cellSize),
    };
  }

  /** The cells of an entry, or `null` when it does not belong in the grid. */
  #cellsOfEntry({ rect, always }: SpatialEntry<T>): Cells | null {
    if (always || !hasArea(rect)) return null;
    const cells = this.#cellsOf(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
    const isWithinLimit =
      cells.left > -CELL_LIMIT && cells.top > -CELL_LIMIT && cells.right < CELL_LIMIT && cells.bottom < CELL_LIMIT;
    return isWithinLimit && countCells(cells) <= MAX_CELLS_PER_ENTRY ? cells : null;
  }

  /** Puts an item that is nowhere where its entry says. */
  #place(item: Item<T>, cells = this.#cellsOfEntry(item.entry)): void {
    item.placed = cells !== null;
    if (!cells) {
      this.#loose.add(item);
      return;
    }
    Object.assign(item, cells);
    for (let column = cells.left; column <= cells.right; column++) {
      for (let row = cells.top; row <= cells.bottom; row++) {
        const key = keyOf(column, row);
        const cell = this.#cells.get(key);
        if (cell) cell.add(item);
        else this.#cells.set(key, new Set([item]));
      }
    }
  }

  /** Takes an item out of its cells or from the loose items. */
  #displace(item: Item<T>): void {
    if (!item.placed) {
      this.#loose.delete(item);
      return;
    }
    for (let column = item.left; column <= item.right; column++) {
      for (let row = item.top; row <= item.bottom; row++) {
        const key = keyOf(column, row);
        const cell = this.#cells.get(key);
        cell?.delete(item);
        if (cell?.size === 0) this.#cells.delete(key);
      }
    }
  }

  /** Puts an item whose entry was replaced in its new place. Most moves stay in the same cells. */
  #move(item: Item<T>): void {
    const cells = this.#cellsOfEntry(item.entry);
    const stays = cells
      ? item.placed &&
        cells.left === item.left &&
        cells.top === item.top &&
        cells.right === item.right &&
        cells.bottom === item.bottom
      : !item.placed;
    if (stays) return;
    this.#displace(item);
    this.#place(item, cells);
  }

  /**
   * Makes a cell twice as large as a typical entry. The geometric mean keeps a few huge entries
   * from deciding. Rebuilds the grid only when the size is off by more than a factor of two.
   */
  #tune(): void {
    this.#untilTuning = this.#items.size;
    let sum = 0;
    let count = 0;
    for (const { entry } of this.#items.values()) {
      if (!hasArea(entry.rect)) continue;
      sum += Math.log2(Math.max(entry.rect.width, entry.rect.height));
      count += 1;
    }
    if (count === 0) return;
    const ideal = 2 ** (sum / count + 1);
    if (ideal <= this.#cellSize * 2 && ideal * 2 >= this.#cellSize) return;
    this.#cellSize = ideal;
    this.#cells.clear();
    this.#loose.clear();
    for (const item of this.#items.values()) this.#place(item);
  }
}
