import { linkedSignal, type Signal } from '@angular/core';

/** The ids that are not in the set; the same list when the set is empty. */
export function without(ids: readonly string[], left: ReadonlySet<string>): readonly string[] {
  return left.size > 0 ? ids.filter((id) => !left.has(id)) : ids;
}

/**
 * A list of one object, another object when nothing of `ids` is left. Repeat the ids over it, and a list that is
 * replaced as a whole ends as one view.
 *
 * `@for` puts new elements before the old ones and then removes the old ones from the end. With thousands of
 * siblings the browser needs five times as long for that as from the start, which is how a view ends.
 *
 * A list that was empty keeps its object. In the first pass after hydration its view has taken over the one of the
 * server, and would leave the elements in it on the page when it ends.
 *
 * @param ids - what the list shows
 */
export function listsOf(ids: Signal<readonly string[]>): Signal<readonly object[]> {
  return linkedSignal<readonly string[], readonly object[]>({
    source: ids,
    computation: (now, last) => {
      const before = new Set(last?.source);
      return last && (before.size === 0 || now.some((id) => before.has(id))) ? last.value : [{}];
    },
  });
}
