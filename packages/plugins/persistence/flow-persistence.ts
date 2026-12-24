import type { Signal } from '@angular/core';
import type { PersistenceError } from './persistence-error';

/** What a restore takes over. */
export interface RestoreOptions {
  /**
   * Whether to show the part of the diagram that was visible.
   *
   * @default true
   */
  readonly viewport?: boolean;
}

/** Saves and restores one flow. */
export interface FlowPersistence {
  /** Whether a snapshot is being loaded. What the user changes meanwhile is replaced by it. */
  readonly loading: Signal<boolean>;
  /** Whether there are changes that are not stored yet. */
  readonly unsaved: Signal<boolean>;
  /** Why the last save, restore or removal did not work, `undefined` after one that did. */
  readonly error: Signal<PersistenceError | undefined>;
  /**
   * Saves the flow now. While a snapshot is being loaded nothing is saved, because it would replace that one.
   *
   * @returns whether it is stored, or a later one that has taken its place
   */
  save(): Promise<boolean>;
  /** Saves the flow after the delay of the autosave, for changes the flow does not know about. */
  saveSoon(): void;
  /**
   * Replaces the flow by what is stored. All of it, or nothing when it is not in order.
   *
   * @param options - what to take over
   * @returns whether there was a snapshot and the flow shows it
   */
  restore(options?: RestoreOptions): Promise<boolean>;
  /**
   * Removes what is stored. The flow stays as it is.
   *
   * @returns whether it is removed
   */
  remove(): Promise<boolean>;
}
