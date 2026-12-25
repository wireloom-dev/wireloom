/** The fields of an object, each of which may be `undefined`. */
export type Loose<Value> = { readonly [Name in keyof Value]?: Value[Name] | undefined };

/** An object without the fields that are `undefined`. */
export const compact = <Value extends object>(value: Loose<Value>): Value =>
  Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as Value;

/** Whether two plain values say the same. A property that is `undefined` is not there, as in JSON. */
export function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const names = (value: object): string[] =>
    Object.keys(value).filter((name) => Reflect.get(value, name) !== undefined);
  const mine = names(a);
  return (
    mine.length === names(b).length &&
    mine.every((name) => Object.hasOwn(b, name) && isSame(Reflect.get(a, name), Reflect.get(b, name)))
  );
}
