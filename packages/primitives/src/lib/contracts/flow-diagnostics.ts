import type { ErrorCode } from '@wireloom/kernel';

/**
 * Errors, checks and the debug log.
 *
 * - **Invariant.** A problem the library can work around is reported here and never thrown. The same
 *   problem is reported once per flow. The codes are upstream's, or a word for a check of development mode.
 * - **Updates.** Synchronous: `(flowError)` hears it. In development the console hears it as well,
 *   unless a handler was added with `injectFlowEvent('flowError', …)`: whether an output has a
 *   listener cannot be seen.
 * - **Server.** The same. The checks that need layout do not run.
 */
export abstract class FlowDiagnostics {
  /**
   * Reports a problem.
   *
   * @param code - the code, a key of `errorMessages`
   * @param message - what is wrong and how to fix it
   */
  abstract report(code: ErrorCode | (string & {}), message: string): void;

  /**
   * Writes to the debug log when the option `debug` is on. Nothing is left of it in production.
   *
   * @param topic - what it is about
   * @param details - values to show
   */
  abstract log(topic: string, ...details: unknown[]): void;
}
