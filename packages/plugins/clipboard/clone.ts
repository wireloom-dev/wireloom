/**
 * A copy of the data of an application. Arrays and plain objects are copied all the way down. A function, a signal, a
 * `Date` or an instance of a class has an identity of its own, so the copy refers to the same one.
 *
 * @param value - the data
 */
export function clone<Value>(value: Value): Value {
  const copies = new Map<object, object>();
  const copy = (current: unknown): unknown => {
    if (typeof current !== 'object' || current === null) return current;
    const known = copies.get(current);
    if (known) return known;
    if (Array.isArray(current)) {
      const list: unknown[] = [];
      copies.set(current, list);
      for (const item of current) list.push(copy(item));
      return list;
    }
    const prototype: unknown = Object.getPrototypeOf(current);
    if (prototype !== null && Object.getPrototypeOf(prototype) !== null) return current;
    const result = {};
    copies.set(current, result);
    for (const [name, item] of Object.entries(current)) {
      // Unlike an assignment, this defines the property, whatever its name is.
      Object.defineProperty(result, name, { value: copy(item), writable: true, enumerable: true, configurable: true });
    }
    return result;
  };
  return copy(value) as Value;
}
