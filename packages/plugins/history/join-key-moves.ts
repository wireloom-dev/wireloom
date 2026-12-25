import type { CommittedTransaction } from '@wireloom/kernel';

/** Longer than the pause of an operating system before a held key repeats. */
const PAUSE = 1000;

const isKeyMove = ({ meta }: CommittedTransaction): boolean => meta.origin === 'user' && meta.label === 'move';

/**
 * Part of the grouping a history has by default: moves with the arrow keys are one step as long as there is less than a
 * second between them, so a key that is held is taken back by one undo.
 *
 * @param previous - the last transaction of the step before
 * @param next - the new transaction
 * @param elapsed - the milliseconds between them
 *
 * @example
 * ```ts
 * const group: HistoryGroup = (previous, next, elapsed) =>
 *   joinKeyMoves(previous, next, elapsed) ||
 *   joinFieldEdits(previous, next, elapsed) ||
 *   (next.meta.label === 'rename' && previous.meta.label === 'rename');
 * ```
 */
export function joinKeyMoves(previous: CommittedTransaction, next: CommittedTransaction, elapsed: number): boolean {
  return elapsed < PAUSE && isKeyMove(previous) && isKeyMove(next);
}
