type Fields = Readonly<Record<string, unknown>>;

/**
 * What the application passes for an element while a live transaction changes it: its object with the fields of the
 * transaction. The same object when they say the same.
 *
 * @param passed - the node or edge of the application
 * @param current - the one the flow has, if any
 * @param fields - the names of the fields that the transaction has written
 */
export function keepFields<Item extends object>(
  passed: Item,
  current: Item | undefined,
  fields: Iterable<string> | undefined,
): Item {
  if (!current || !fields) return passed;
  const now = current as Fields;
  const merged: Record<string, unknown> = { ...(passed as Fields) };
  let differs = false;
  for (const field of fields) {
    if (Object.is(merged[field], now[field])) continue;
    differs = true;
    if (field in now) merged[field] = now[field];
    else Reflect.deleteProperty(merged, field);
  }
  return differs ? (merged as Item) : passed;
}
