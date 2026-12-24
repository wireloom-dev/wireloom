import { computed, untracked } from '@angular/core';
import type { SpatialEntry, SpatialIndex } from '@wireloom/kernel';

/**
 * Reads without making the caller follow what is read. With `untracked` alone the states would not
 * see that a `computed` is running, and might take over an array of the application in the middle of it.
 */
const readApart = <T>(read: () => T): T => untracked(computed(read));

/** Whether the entries are in the order of the ids. Not every id has an entry. */
function inOrder<T>(index: SpatialIndex<T>, ids: readonly string[]): boolean {
  let at = 0;
  for (const { id } of index.entries()) {
    while (at < ids.length && ids[at] !== id) at++;
    if (at === ids.length) return false;
  }
  return true;
}

/**
 * An index with at most one entry per id, in the order of the ids. It is made when somebody first asks
 * for it and catches up when somebody asks again, so what changes in between costs a note.
 */
export class KeptIndex<T> {
  private index: SpatialIndex<T> | undefined;
  /** The ids whose entry is out of date. */
  private readonly changed = new Set<string>();
  /** The ids the index was last put in the order of. */
  private ids: readonly string[] = [];

  /**
   * @param create - makes an empty index
   * @param entryOf - makes the entry of an id; nothing when it has no place
   */
  constructor(
    private readonly create: () => SpatialIndex<T>,
    private readonly entryOf: (id: string) => SpatialEntry<T> | undefined,
  ) {}

  /** Notes that the entries of these ids are out of date, or that the ids are new or gone. */
  mark(ids: Iterable<string>): void {
    if (this.index) for (const id of ids) this.changed.add(id);
  }

  /**
   * The index as things are now.
   *
   * @param ids - every id, in order
   */
  upToDate(ids: readonly string[]): SpatialIndex<T> {
    const { index } = this;
    if (index && this.changed.size === 0 && ids === this.ids) return index;
    this.index = readApart(() => (index ? this.catchUp(index, ids) : this.build(ids)));
    this.changed.clear();
    this.ids = ids;
    return this.index;
  }

  /** Forgets the index. The next question makes a new one. */
  reset(): void {
    this.index = undefined;
    this.changed.clear();
    this.ids = [];
  }

  private build(ids: readonly string[]): SpatialIndex<T> {
    const index = this.create();
    index.load(ids.flatMap((id) => this.entryOf(id) ?? []));
    return index;
  }

  private catchUp(index: SpatialIndex<T>, ids: readonly string[]): SpatialIndex<T> {
    let orderMayDiffer = ids !== this.ids;
    for (const id of this.changed) {
      const entry = this.entryOf(id);
      if (!entry) {
        index.remove(id);
        continue;
      }
      // It goes to the end, wherever its id is: the node of an edge may have come later than the edge.
      orderMayDiffer ||= !index.get(id);
      index.update(entry);
    }
    if (orderMayDiffer && !inOrder(index, ids)) {
      const entries = ids.flatMap((id) => index.get(id) ?? []);
      index.clear();
      index.load(entries);
    }
    return index;
  }
}
