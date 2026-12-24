import type { Edge } from '@wireloom/kernel';

/** Whether two lists have the same items in the same order. */
export function sameItems<Item>(
  a: readonly Item[],
  b: readonly Item[],
  same: (a: Item, b: Item) => boolean = Object.is,
): boolean {
  return a === b || (a.length === b.length && a.every((item, index) => same(item, b[index] as Item)));
}

/** Whether two edges connect the same handles. Without an id the first handle is meant, as with `null`. */
export const sameEnds = (a: Edge, b: Edge): boolean =>
  a === b ||
  (a.source === b.source &&
    a.target === b.target &&
    (a.sourceHandle ?? null) === (b.sourceHandle ?? null) &&
    (a.targetHandle ?? null) === (b.targetHandle ?? null));
