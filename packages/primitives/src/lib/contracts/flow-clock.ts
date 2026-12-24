import type { Unregister } from '../types';

/**
 * Time. Nothing else in the library asks for the time, a frame or a timer.
 *
 * - **Invariant.** All callbacks of one frame get the same time, which never goes back.
 * - **Updates.** Callbacks run outside any reactive context and may write signals.
 * - **Server.** Time stands still and no callback ever runs.
 */
export abstract class FlowClock {
  /** The time in milliseconds, from an arbitrary start. */
  abstract now(): number;

  /**
   * Runs a callback in the next frame, once.
   *
   * @param callback - receives the time
   * @param key - requests with the same key are one: the latest callback runs, in the place of the first
   * @returns takes the request back
   */
  abstract frame(callback: (time: number) => void, key?: unknown): Unregister;

  /**
   * Runs a callback after a delay, once.
   *
   * @param callback - receives the time
   * @param delay - milliseconds
   * @returns takes the request back
   */
  abstract timeout(callback: (time: number) => void, delay: number): Unregister;
}
