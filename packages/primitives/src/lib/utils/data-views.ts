import { computed, type Signal } from '@angular/core';
import type { MaybeSignal } from '../types';
import { readMaybeSignal } from './coerce';
import { shallowEqual } from './shallow-equal';

/**
 * A part of one element, or of several. There is one signal per id, so an element that did not change keeps its object.
 *
 * @param ids - an id, or a list of them; an unknown one is left out of the list
 * @param view - makes the part from the element with the id, or gives what stands for no element
 */
export function dataViews(
  ids: MaybeSignal<string | readonly string[] | null | undefined>,
  view: (id: string) => object | null | undefined,
): Signal<unknown> {
  const viewOf = (id: string): Signal<object | null | undefined> => computed(() => view(id), { equal: shallowEqual });
  const views = computed(() => {
    const value = readMaybeSignal(ids);
    if (typeof value === 'string') return viewOf(value);
    return value ? value.map(viewOf) : null;
  });
  return computed(
    () => {
      const current = views();
      if (!current) return null;
      return Array.isArray(current) ? current.flatMap((each) => each() ?? []) : current();
    },
    { equal: shallowEqual },
  );
}
