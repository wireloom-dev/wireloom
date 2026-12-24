/** An array or an object literal, which is compared by what is in it. */
function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return Array.isArray(value) || prototype === Object.prototype || prototype === null;
}

/** The keys that have another value in `b` than in `a`, or `undefined` when one of them has no keys. */
export function differingKeys(a: unknown, b: unknown): string[] | undefined {
  if (!isPlain(a) || !isPlain(b) || Array.isArray(a) !== Array.isArray(b)) return undefined;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (key) => Object.hasOwn(a, key) !== Object.hasOwn(b, key) || !isSame(a[key], b[key]),
  );
}

/** Whether two values are equal. A form copies the objects it edits, so they are compared by their content. */
export function isSame(a: unknown, b: unknown): boolean {
  return Object.is(a, b) || differingKeys(a, b)?.length === 0;
}
