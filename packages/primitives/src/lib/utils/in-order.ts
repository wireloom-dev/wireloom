/**
 * Some ids in the order of all of them, which is the one of the array of the application.
 *
 * @param all - every id, read only when there is an order to decide
 */
export const inOrder = (all: () => readonly string[], some: ReadonlySet<string>): readonly string[] =>
  some.size > 1 ? all().filter((id) => some.has(id)) : [...some];
