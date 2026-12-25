import type { CommittedTransaction, TransactionChanges } from '@wireloom/kernel';

/** As long as the pause that ends a series of moves with the arrow keys. */
const PAUSE = 1000;

/** Whether a value is compared by what is in it. A form copies the objects it edits. */
const isPlain = (value: unknown): value is Record<string, unknown> =>
  Array.isArray(value) ||
  (typeof value === 'object' &&
    value !== null &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value) as object | null));

/** The ways to everything that is different, each with the new value at its end. */
function differences(before: unknown, after: unknown, path: readonly string[] = []): [string[], unknown][] {
  if (Object.is(before, after)) return [];
  if (!isPlain(before) || !isPlain(after) || Array.isArray(before) !== Array.isArray(after))
    return [[[...path], after]];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) =>
    differences(before[key], after[key], [...path, key]),
  );
}

/** The data a transaction writes, when that is all it does. */
function dataOf({
  nodeChanges,
  edgeChanges,
}: TransactionChanges): { id: string; data: Record<string, unknown> } | undefined {
  const [change, ...others] = nodeChanges;
  return change?.type === 'data' && others.length + edgeChanges.length === 0
    ? { id: change.id, data: change.data }
    : undefined;
}

/** Which field of which node somebody has typed into. */
function fieldOf({ meta, inverse, ...changes }: CommittedTransaction): string | undefined {
  const after = dataOf(changes);
  const before = dataOf(inverse);
  if (meta.origin !== 'user' || !after || !before) return undefined;
  // The inverse has all of the data, the change only what it writes.
  const [first, ...others] = differences({ ...before.data }, { ...before.data, ...after.data });
  if (!first || others.length > 0) return undefined;
  const [path, value] = first;
  const isText = typeof value === 'string' || typeof value === 'number';
  return isText ? JSON.stringify([after.id, meta.label, ...path]) : undefined;
}

/**
 * Part of the grouping a history has by default: what the user types into one field of the `data` of a node is one
 * step, as long as there is less than a second between two edits. Another field starts a new step, and so does a
 * switch or a check box, which is no typing.
 *
 * @param previous - the last transaction of the step before
 * @param next - the new transaction
 * @param elapsed - the milliseconds between them
 *
 * @example
 * ```ts
 * // Typing is one step, and every move with an arrow key one of its own.
 * const group: HistoryGroup = joinFieldEdits;
 * ```
 */
export function joinFieldEdits(previous: CommittedTransaction, next: CommittedTransaction, elapsed: number): boolean {
  if (elapsed >= PAUSE) return false;
  const field = fieldOf(previous);
  return field !== undefined && field === fieldOf(next);
}
