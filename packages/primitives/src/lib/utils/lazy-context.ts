import { computed, type Signal } from '@angular/core';

/** How each property of a context is found. */
type Readers<Source, Context> = {
  readonly [Key in keyof Context]: Context[Key] extends Signal<infer Value> ? (source: Source) => Value : never;
};

/**
 * Makes contexts with one signal per property. A property is made when it is first read, so what uses two of them
 * pays for two: the getters are shared by all contexts, and the first read replaces one with the signal.
 *
 * @param readers - how each property is found
 * @returns makes the context of one source
 */
export function lazyContext<Source, Context>(readers: Readers<Source, Context>): (source: Source) => Context {
  const prototype = {};
  for (const name of Object.keys(readers) as (string & keyof Context)[]) {
    const read = readers[name];
    Object.defineProperty(prototype, name, {
      enumerable: true,
      get(this: { readonly from: Source }): Signal<unknown> {
        const value = computed(() => read(this.from));
        Object.defineProperty(this, name, { value, enumerable: true });
        return value;
      },
    });
  }
  // No property of a context has this name.
  return (source) => Object.create(prototype, { from: { value: source } }) as Context;
}
