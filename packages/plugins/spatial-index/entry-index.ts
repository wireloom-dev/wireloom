import {
  getDistanceToRect,
  getOverlappingArea,
  rectContainsPoint,
  type Box,
  type Rect,
  type SpatialEntry,
  type SpatialIndex,
  type XYPosition,
} from '@wireloom/kernel';
import { sortBy } from './sort-by';

/** An entry and what an index knows about it. */
export interface Item<T> extends Box {
  entry: SpatialEntry<T>;
  /** The place in the order of the index. */
  readonly order: number;
  /** The area of its rectangle. */
  area: number;
  /** Whether it is in the structure of the index. Every query looks at the others. */
  isPlaced: boolean;
}

/**
 * Whether two boxes share a point, a border included. This is wider than the overlap of a `search`, which is
 * decided afterwards, and is the same as the test of `at`.
 */
export const meets = (one: Readonly<Box>, other: Readonly<Box>): boolean =>
  one.x <= other.x2 && one.y <= other.y2 && one.x2 >= other.x && one.y2 >= other.y;

/** `getOverlappingArea` of the kernel, for boxes. */
const overlapOf = (one: Readonly<Box>, other: Readonly<Box>): number =>
  Math.ceil(
    Math.max(0, Math.min(one.x2, other.x2) - Math.max(one.x, other.x)) *
      Math.max(0, Math.min(one.y2, other.y2) - Math.max(one.y, other.y)),
  );

/**
 * Whether an entry can be looked up by its place. One without an area is in every rectangle, one marked `always`
 * as well, and one with a number that is not finite is nowhere in particular.
 */
function hasPlace({ always, rect: { x, y, width, height } }: SpatialEntry<unknown>): boolean {
  const area = width * height;
  return (
    !always && width > 0 && area > 0 && area < Infinity && Number.isFinite(x + width) && Number.isFinite(y + height)
  );
}

/**
 * What the indexes have in common: the entries in their order, the ones without a place, and the exact test of
 * every query. An implementation finds the candidates.
 */
export abstract class EntryIndex<T, Placed extends Item<T>> implements SpatialIndex<T> {
  protected readonly items = new Map<string, Placed>();
  private readonly loose = new Set<Placed>();
  private nextOrder = 0;

  /** Makes the item of a new entry. Its box is filled in before it is placed. */
  protected abstract create(entry: SpatialEntry<T>, order: number): Placed;
  /** Takes an item into the structure. */
  protected abstract place(item: Placed): void;
  /** Takes an item out of the structure. Its box is still the old one. */
  protected abstract displace(item: Placed): void;
  /** Follows an item of the structure whose box has changed. */
  protected abstract move(item: Placed): void;
  /** Forgets the structure. */
  protected abstract reset(): void;
  /**
   * Hands on each placed item that meets an area once, in any order. It may hand on others too.
   *
   * @param area - the area; `found` may make it smaller on the way
   * @param found - takes an item
   */
  protected abstract visit(area: Readonly<Box>, found: (item: Placed) => void): void;

  insert(entry: SpatialEntry<T>): void {
    this.update(entry);
  }

  update(entry: SpatialEntry<T>): void {
    let item = this.items.get(entry.id);
    if (item) item.entry = entry;
    else {
      item = this.create(entry, this.nextOrder++);
      this.items.set(entry.id, item);
    }
    const wasPlaced = item.isPlaced;
    if (!hasPlace(entry)) {
      if (wasPlaced) this.displace(item);
      item.isPlaced = false;
      this.loose.add(item);
      return;
    }
    const { x, y, width, height } = entry.rect;
    item.x = x;
    item.y = y;
    item.x2 = x + width;
    item.y2 = y + height;
    item.area = width * height;
    if (wasPlaced) {
      this.move(item);
      return;
    }
    item.isPlaced = true;
    this.loose.delete(item);
    this.place(item);
  }

  remove(id: string): void {
    const item = this.items.get(id);
    if (!item) return;
    this.items.delete(id);
    if (item.isPlaced) this.displace(item);
    else this.loose.delete(item);
  }

  clear(): void {
    this.items.clear();
    this.loose.clear();
    this.reset();
  }

  load(entries: Iterable<SpatialEntry<T>>): void {
    for (const entry of entries) this.update(entry);
  }

  get(id: string): SpatialEntry<T> | undefined {
    return this.items.get(id)?.entry;
  }

  *entries(): Iterable<SpatialEntry<T>> {
    for (const { entry } of this.items.values()) yield entry;
  }

  search(rect: Readonly<Rect>, partially = false, target: SpatialEntry<T>[] = []): SpatialEntry<T>[] {
    const { x, y, width, height } = rect;
    const area = { x, y, x2: x + width, y2: y + height };
    const isInside = (overlap: number, own: number): boolean => (partially && overlap > 0) || overlap >= own;
    return this.collect(
      area,
      ({ always, rect: own }) => always === true || isInside(getOverlappingArea(rect, own), own.width * own.height),
      // The same with the numbers at hand. To read the ones of the entry takes most of the time of a query.
      (item) => isInside(overlapOf(area, item), item.area),
      target,
    );
  }

  at(point: Readonly<XYPosition>): SpatialEntry<T>[] {
    const { x, y } = point;
    const area = { x, y, x2: x, y2: y };
    return this.collect(
      area,
      ({ rect }) => rectContainsPoint(rect, point),
      (item) => meets(item, area),
      [],
    );
  }

  nearest(point: Readonly<XYPosition>, radius: number): SpatialEntry<T> | undefined {
    const { x, y } = point;
    const area: Box = { x, y, x2: x, y2: y };
    // The distance of an entry is rounded, and so are the sides of this square. The margin is larger than both
    // errors, so nothing within the distance is outside of the square.
    const reachOut = (distance: number): void => {
      const reach = distance + (Math.abs(x) + Math.abs(y) + distance) * 4 * Number.EPSILON;
      area.x = x - reach;
      area.y = y - reach;
      area.x2 = x + reach;
      area.y2 = y + reach;
    };
    let nearest: Placed | undefined;
    let shortest = Infinity;
    const compare = (item: Placed): void => {
      const distance = getDistanceToRect(point, item.entry.rect);
      if (!(distance <= radius) || distance > shortest) return;
      if (distance < shortest) {
        shortest = distance;
        nearest = item;
        reachOut(distance);
      } else if (nearest && item.order < nearest.order) nearest = item;
    };
    reachOut(radius);
    this.loose.forEach(compare);
    this.visit(area, compare);
    return nearest?.entry;
  }

  /**
   * Puts the entries that pass a test into `target`, in the order of the index.
   *
   * @param area - where the placed ones can be
   * @param testLoose - the test of an entry without a place
   * @param testPlaced - the test of an item in the structure
   */
  private collect(
    area: Readonly<Box>,
    testLoose: (entry: SpatialEntry<T>) => boolean,
    testPlaced: (item: Placed) => boolean,
    target: SpatialEntry<T>[],
  ): SpatialEntry<T>[] {
    const met: Placed[] = [];
    for (const item of this.loose) if (testLoose(item.entry)) met.push(item);
    this.visit(area, (item) => {
      if (testPlaced(item)) met.push(item);
    });
    target.length = 0;
    for (const { entry } of sortBy(met, ({ order }) => order)) target.push(entry);
    return target;
  }
}
