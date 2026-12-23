import { getDistanceToRect, rectContainsPoint } from '../geometry/index.js';
import type { Rect, XYPosition } from '../model/index.js';
import { isInside } from './match.js';
import type { SpatialEntry, SpatialIndex } from './spatial.js';

/** The reference index: every query looks at every entry. Any other index must give the same answers. */
export class LinearIndex<T> implements SpatialIndex<T> {
  readonly #entries = new Map<string, SpatialEntry<T>>();

  /** {@inheritDoc SpatialIndex.insert} */
  insert(entry: SpatialEntry<T>): void {
    this.#entries.set(entry.id, entry);
  }

  /** {@inheritDoc SpatialIndex.update} */
  update(entry: SpatialEntry<T>): void {
    this.#entries.set(entry.id, entry);
  }

  /** {@inheritDoc SpatialIndex.remove} */
  remove(id: string): void {
    this.#entries.delete(id);
  }

  /** {@inheritDoc SpatialIndex.clear} */
  clear(): void {
    this.#entries.clear();
  }

  /** {@inheritDoc SpatialIndex.load} */
  load(entries: Iterable<SpatialEntry<T>>): void {
    for (const entry of entries) this.insert(entry);
  }

  /** {@inheritDoc SpatialIndex.get} */
  get(id: string): SpatialEntry<T> | undefined {
    return this.#entries.get(id);
  }

  /** {@inheritDoc SpatialIndex.entries} */
  entries(): Iterable<SpatialEntry<T>> {
    return this.#entries.values();
  }

  /** {@inheritDoc SpatialIndex.search} */
  search(rect: Readonly<Rect>, partially = false, target: SpatialEntry<T>[] = []): SpatialEntry<T>[] {
    target.length = 0;
    for (const entry of this.#entries.values()) if (isInside(entry, rect, partially)) target.push(entry);
    return target;
  }

  /** {@inheritDoc SpatialIndex.at} */
  at(point: Readonly<XYPosition>): SpatialEntry<T>[] {
    return [...this.#entries.values()].filter(({ rect }) => rectContainsPoint(rect, point));
  }

  /** {@inheritDoc SpatialIndex.nearest} */
  nearest(point: Readonly<XYPosition>, radius: number): SpatialEntry<T> | undefined {
    let nearest: SpatialEntry<T> | undefined;
    let shortest = Infinity;
    for (const entry of this.#entries.values()) {
      const distance = getDistanceToRect(point, entry.rect);
      if (distance <= radius && distance < shortest) {
        nearest = entry;
        shortest = distance;
      }
    }
    return nearest;
  }
}
