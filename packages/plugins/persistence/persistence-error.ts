/**
 * What went wrong:
 *
 * - `storage`: the storage has thrown or rejected, for example because it is full or blocked. `cause` has its error.
 * - `data`: the flow has something in it that cannot be stored, such as a function or an instance of a class.
 * - `invalid`: what is stored is not a snapshot, or not in order.
 * - `newer`: what is stored comes from a newer version of the application or of the library.
 * - `migration`: a migration is missing or has thrown.
 */
export type PersistenceErrorCode = 'storage' | 'data' | 'invalid' | 'newer' | 'migration';

/** Why a diagram was not saved or not restored. */
export class PersistenceError extends Error {
  /** Tells it from other errors, also when it comes from another copy of the library. */
  override readonly name = 'PersistenceError';

  /**
   * @param code - what went wrong
   * @param message - for the developer
   * @param cause - the error behind it
   */
  constructor(
    /** What went wrong. */
    readonly code: PersistenceErrorCode,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
  }
}
