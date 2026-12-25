import type { Signal } from '@angular/core';
import type { CommittedTransaction } from '@wireloom/kernel';

/** The undo and redo of one flow. */
export interface FlowHistory {
  /** Whether there is a step to take back. */
  readonly canUndo: Signal<boolean>;
  /** Whether there is a step to bring back. */
  readonly canRedo: Signal<boolean>;
  /**
   * Takes back the last step. It does nothing while the user or another participant is dragging or resizing
   * what the step has changed.
   *
   * @returns whether something was taken back
   */
  undo(): boolean;
  /**
   * Brings back the step that was taken back last.
   *
   * @returns whether something was brought back
   */
  redo(): boolean;
  /** Forgets every step. Call it when you load another document. */
  clear(): void;
}

/**
 * Decides whether a transaction becomes a step.
 *
 * It is not asked about what is never a step: what undo and redo did themselves, what another participant did
 * (origin `remote`), what a plugin has computed from the state (origin `derived`), and the sizes the browser has found out. For a transaction that only selects, the answer
 * says whether undo restores that selection together with the step around it.
 *
 * @param transaction - look at `meta.origin` and `meta.label`
 * @returns `false` to leave it out
 */
export type HistoryFilter = (transaction: CommittedTransaction) => boolean;

/**
 * Decides whether a transaction belongs to the step before it, so that one undo takes back both. It is asked only
 * when nothing was undone, redone or selected in between.
 *
 * @param previous - the last transaction of that step
 * @param next - the new transaction
 * @param elapsed - the milliseconds between them
 */
export type HistoryGroup = (previous: CommittedTransaction, next: CommittedTransaction, elapsed: number) => boolean;
