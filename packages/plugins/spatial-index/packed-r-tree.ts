import type { Box, SpatialEntry, SpatialIndex } from '@wireloom/kernel';
import { boxAround, boxesFor, meetsAt, write, type Boxes } from './boxes';
import { EntryIndex, meets, type Item } from './entry-index';
import { alongHilbertCurve } from './hilbert';

/** How many boxes one box of the next level is around. */
const FANOUT = 16;
/** What stands in the place of an item that is gone. */
const NOWHERE: Box = { x: NaN, y: NaN, x2: NaN, y2: NaN };

interface PackedItem<T> extends Item<T> {
  /** The place in the tree, -1 when it has none. An item that comes back finds its old one. */
  slot: number;
}

/** One level of the tree. The boxes of the lowest one are those of the items. */
interface Level {
  readonly boxes: Boxes;
  readonly count: number;
}

const levelOf = (count: number): Level => ({ boxes: boxesFor(count), count });

/** The box around the boxes of a level that one box of the next level stands for. */
const boxAbove = ({ boxes, count }: Level, parent: number): Box =>
  boxAround(boxes, parent * FANOUT, Math.min((parent + 1) * FANOUT, count));

/**
 * All boxes in blocks of numbers, sorted once. An item that moves keeps its place in the tree, and the boxes around
 * it grow; new items wait beside the tree. When there is too much of either, the next query sorts again.
 */
export class PackedRTree<T> extends EntryIndex<T, PackedItem<T>> {
  private readonly waiting = new Set<PackedItem<T>>();
  private slots: readonly PackedItem<T>[] = [];
  private levels: readonly Level[] = [];
  /** How many boxes of the tree have changed since it was made. */
  private changes = 0;
  /** Whether the tree has to be made again before it is asked. Until then nothing is written to it. */
  private isStale = false;

  protected override create(entry: SpatialEntry<T>, order: number): PackedItem<T> {
    return { entry, order, isPlaced: false, x: 0, y: 0, x2: 0, y2: 0, area: 0, slot: -1 };
  }

  protected override place(item: PackedItem<T>): void {
    if (item.slot >= 0) this.move(item);
    else if (!this.isStale) {
      this.waiting.add(item);
      // Each query looks at every item that waits, and must not notice it.
      this.isStale = this.waiting.size > 32 + this.slots.length / 64;
    }
  }

  protected override displace(item: PackedItem<T>): void {
    if (!this.waiting.delete(item)) this.change(item.slot, NOWHERE);
  }

  protected override move(item: PackedItem<T>): void {
    if (item.slot >= 0) this.change(item.slot, item);
  }

  protected override reset(): void {
    this.waiting.clear();
    this.slots = [];
    this.levels = [];
    this.changes = 0;
    this.isStale = false;
  }

  protected override visit(area: Readonly<Box>, found: (item: PackedItem<T>) => void): void {
    if (this.isStale) this.build();
    for (const item of this.waiting) if (meets(item, area)) found(item);
    this.descend(this.levels.length - 1, 0, FANOUT, area, found);
  }

  /** Looks at the boxes of a level from one number to another, and below the ones that meet the area. */
  protected descend(
    height: number,
    from: number,
    to: number,
    area: Readonly<Box>,
    found: (item: PackedItem<T>) => void,
  ): void {
    const level = this.levels[height];
    if (!level) return;
    for (let index = from; index < Math.min(to, level.count); index++) {
      if (!meetsAt(level.boxes, index, area)) continue;
      const item = height === 0 ? this.slots[index] : undefined;
      if (item) found(item);
      else this.descend(height - 1, index * FANOUT, (index + 1) * FANOUT, area, found);
    }
  }

  /** Writes a box of the lowest level, and makes the ones around it fit. */
  private change(slot: number, box: Readonly<Box>): void {
    if (this.isStale) return;
    let index = slot;
    let next = box;
    for (const level of this.levels) {
      if (!write(level.boxes, index, next)) break;
      index = Math.floor(index / FANOUT);
      next = boxAbove(level, index);
    }
    // After many changes the items are no longer next to their neighbours.
    this.isStale = ++this.changes > 32 + this.slots.length / 4;
  }

  private build(): void {
    const placed: PackedItem<T>[] = [];
    for (const item of this.items.values()) {
      item.slot = -1;
      if (item.isPlaced) placed.push(item);
    }
    this.reset();
    this.slots = alongHilbertCurve(placed);
    let level = levelOf(placed.length);
    const levels = [level];
    this.slots.forEach((item, slot) => {
      item.slot = slot;
      write(level.boxes, slot, item);
    });
    while (level.count > FANOUT) {
      const above = levelOf(Math.ceil(level.count / FANOUT));
      for (let parent = 0; parent < above.count; parent++) write(above.boxes, parent, boxAbove(level, parent));
      levels.push(above);
      level = above;
    }
    this.levels = levels;
  }
}

/**
 * A packed R-tree, for a graph that is built once and then looked at: it has the fastest answers. Moving what is
 * there is cheap too. After many new entries it sorts all of them again, in the middle of a query.
 *
 * @returns an empty index
 * @example
 * ```ts
 * providers: [provideWireloom(withSpatialIndex(packedRTree))]
 * ```
 */
export function packedRTree<Value>(): SpatialIndex<Value> {
  return new PackedRTree<Value>();
}
