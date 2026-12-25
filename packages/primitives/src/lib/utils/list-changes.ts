import { addChange, removeChange, type AddChange, type RemoveChange } from '@wireloom/kernel';

/**
 * The changes that turn one list of nodes or edges into another. No change says that elements which stay have changed
 * places, so the order comes with them when they have. An element that comes in between has the index in its `add`.
 *
 * @param before - the elements as they are, each id once
 * @param after - the elements as they should be
 * @param changeOf - the change that turns an element into the other with its id
 * @param duplicate - hears of an id that is in the new list twice; the last one with it wins, in the place of the first
 */
export function listChanges<Item extends { readonly id: string }, Change>(
  before: readonly Item[],
  after: readonly Item[],
  changeOf: (before: Item, after: Item) => Change | undefined,
  duplicate?: (id: string) => void,
): { changes: (Change | AddChange<Item> | RemoveChange)[]; order: readonly string[] | undefined } {
  const known = new Map(before.map((item) => [item.id, item]));
  const next = new Map<string, Item>();
  for (const item of after) {
    if (next.has(item.id)) duplicate?.(item.id);
    next.set(item.id, item);
  }

  const changes: (Change | AddChange<Item> | RemoveChange)[] = [];
  const stayed: string[] = [];
  for (const { id } of before) {
    if (next.has(id)) stayed.push(id);
    else changes.push(removeChange(id));
  }
  let index = 0;
  let kept = 0;
  let reordered = false;
  for (const [id, item] of next) {
    const old = known.get(id);
    if (old) {
      if (stayed[kept] !== id) reordered = true;
      kept += 1;
      const change = old === item ? undefined : changeOf(old, item);
      if (change) changes.push(change);
    } else {
      // Behind the last one that stays, the end is the right place without an index.
      changes.push(kept < stayed.length ? { ...addChange(item), index } : addChange(item));
    }
    index += 1;
  }
  return { changes, order: reordered ? [...next.keys()] : undefined };
}
