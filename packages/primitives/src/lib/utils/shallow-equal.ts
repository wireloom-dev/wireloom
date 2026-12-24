/**
 * Whether two values are the same, or are lists, maps, sets or plain objects with the same entries.
 * Use it as the `equal` of a `computed` that builds a new list or object each time.
 *
 * @param a - one value
 * @param b - the other
 *
 * @example
 * ```ts
 * const ids = computed(() => nodes().map((node) => node.id), { equal: shallowEqual });
 * ```
 */
export function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Map && b instanceof Map) {
    return a.size === b.size && [...a].every(([key, value]) => b.has(key) && Object.is(value, b.get(key)));
  }
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((value) => b.has(value));
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && Object.is(Reflect.get(a, key), Reflect.get(b, key)))
  );
}
