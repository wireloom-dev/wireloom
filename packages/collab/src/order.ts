/** What decides where an element is: a number, and its id where two people have given the same number. */
export type Placed = readonly [id: string, order: number];

/** Compares the places of two elements. Every client gives the same answer. */
export const byPlace = ([one, first]: Placed, [other, second]: Placed): number =>
  first - second || (one < other ? -1 : Number(one > other));

/** The longest part of a list that is in order already. */
function inOrder(list: readonly Placed[]): Placed[] {
  /** The last element of the best part of each length, and what comes before each element in its part. */
  const ends: Placed[] = [];
  const before = new Map<Placed, Placed | undefined>();
  for (const placed of list) {
    let [low, high] = [0, ends.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      const end = ends[middle];
      if (end && byPlace(end, placed) < 0) low = middle + 1;
      else high = middle;
    }
    before.set(placed, ends[low - 1]);
    ends[low] = placed;
  }
  const part: Placed[] = [];
  for (let at = ends.at(-1); at; at = before.get(at)) part.push(at);
  return part.reverse();
}

/**
 * The numbers that put elements into an order, with as few new ones as possible: whoever moves one element to the
 * front writes one number, so that it and what somebody else moves at the same time both arrive.
 *
 * @param ids - the elements in their new order
 * @param orderOf - the number an element has, `undefined` for a new one
 * @returns the elements that get another number
 */
export function place(ids: readonly string[], orderOf: (id: string) => number | undefined): Map<string, number> {
  const known = ids.flatMap((id): Placed[] => {
    const order = orderOf(id);
    return order === undefined ? [] : [[id, order]];
  });
  const kept = new Map(inOrder(known));
  const next = new Map<string, number>();
  let last: number | undefined;
  for (let index = 0; index < ids.length;) {
    const own = kept.get(ids[index] ?? '');
    if (own !== undefined) {
      last = own;
      index += 1;
      continue;
    }
    let end = index;
    while (end < ids.length && !kept.has(ids[end] ?? '')) end += 1;
    const count = end - index;
    const after = kept.get(ids[end] ?? '');
    const from: number = last ?? (after ?? count) - count - 1;
    const step = ((after ?? from + count + 1) - from) / (count + 1);
    for (let at = 1; at <= count; at += 1) {
      const order = from + step * at;
      // There is no number between the two any more, or both have the same one.
      if (!(order > from + step * (at - 1)) || (after !== undefined && order >= after)) {
        return new Map(ids.map((id, all) => [id, all]));
      }
      next.set(ids[index + at - 1] ?? '', order);
    }
    index = end;
  }
  return next;
}
