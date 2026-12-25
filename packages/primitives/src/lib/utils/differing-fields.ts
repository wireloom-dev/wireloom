type Fields = Readonly<Record<string, unknown>>;

/** The fields that differ: with their new value, or absent now. */
export function differingFields(before: object, after: object): { changed: Record<string, unknown>; gone: string[] } {
  const old = before as Fields;
  const changed = Object.entries(after).filter(([name, value]) => !(name in old) || !Object.is(old[name], value));
  return { changed: Object.fromEntries(changed), gone: Object.keys(old).filter((name) => !(name in after)) };
}
