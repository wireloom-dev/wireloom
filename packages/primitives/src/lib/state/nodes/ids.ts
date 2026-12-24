import { signal } from '@angular/core';
import { sameItems } from '../../utils/equality';

/** Ids with a property, such as "selected". A write costs the size of the set, not of the graph. */
export class IdSet {
  private readonly entries = new Set<string>();
  private readonly list = signal<readonly string[]>([], { equal: sameItems });
  private dirty = false;

  /** The ids, in the order they came. */
  readonly ids = this.list.asReadonly();

  /** Notes whether an id belongs to the set. The signal has it after {@link flush}. */
  put(id: string, present: boolean): void {
    if (present === this.entries.has(id)) return;
    if (present) this.entries.add(id);
    else this.entries.delete(id);
    this.dirty = true;
  }

  /** Publishes what was put. */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.list.set([...this.entries]);
  }

  /** Puts back an earlier value of {@link ids}. */
  restore(ids: readonly string[]): void {
    this.entries.clear();
    for (const id of ids) this.entries.add(id);
    this.dirty = false;
    this.list.set(ids);
  }
}
