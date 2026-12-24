import type { CommittedTransaction, TransactionChanges } from '@wireloom/kernel';
import { differingKeys } from './same';

/** As long as the pause that ends a series of moves with the arrow keys. */
const PAUSE = 1000;

/** The way to the one text or number that is different, `undefined` when something else is. */
function pathOf(before: unknown, after: unknown): readonly string[] | undefined {
  const [key, ...others] = differingKeys(before, after) ?? [];
  if (key === undefined) return typeof after === 'string' || typeof after === 'number' ? [] : undefined;
  if (others.length > 0) return undefined;
  const rest = pathOf((before as Record<string, unknown>)[key], (after as Record<string, unknown>)[key]);
  return rest && [key, ...rest];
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
  const path = pathOf({ ...before.data }, { ...before.data, ...after.data });
  return path && JSON.stringify([after.id, meta.label, ...path]);
}

/**
 * A grouping for a history: what the user types into one field is one step, as long as there is less than a second
 * between two edits. Another field starts a new step, and so does a switch or a check box, which is no typing.
 *
 * @param previous - the last transaction of the step before
 * @param next - the new transaction
 * @param elapsed - the milliseconds between them
 *
 * @example
 * ```ts
 * // [historyGroup]="group", in the place of the default `joinKeyMoves`
 * const group: HistoryGroup = (previous, next, elapsed) =>
 *   joinKeyMoves(previous, next, elapsed) || joinFieldEdits(previous, next, elapsed);
 * ```
 */
export function joinFieldEdits(previous: CommittedTransaction, next: CommittedTransaction, elapsed: number): boolean {
  if (elapsed >= PAUSE) return false;
  const field = fieldOf(previous);
  return field !== undefined && field === fieldOf(next);
}
