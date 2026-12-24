/**
 * Sorts values by a number. The numbers are sorted, each with the place of its value behind it: the native sort of
 * a typed array needs no comparison function, which makes it several times as fast.
 *
 * @param values - the values, which are left as they are
 * @param order - a whole number for a value. Times the number of values it has to be less than 2 ** 53
 */
export function sortBy<Value>(values: readonly Value[], order: (value: Value) => number): Value[] {
  const { length } = values;
  const keys = new Float64Array(length);
  values.forEach((value, index) => {
    keys[index] = order(value) * length + index;
  });
  keys.sort();
  const sorted: Value[] = [];
  for (const key of keys) {
    const value = values[key - Math.floor(key / length) * length];
    if (value !== undefined) sorted.push(value);
  }
  return sorted;
}
