import { untracked } from '@angular/core';
import type { Unregister } from '../types';

interface FrameRequest {
  callback: (time: number) => void;
}

/**
 * What waits for the next frame. Everything in it shares one callback of the platform, so however
 * much moves at once, the browser is asked for one frame.
 */
export class FrameQueue {
  private waiting = new Map<unknown, FrameRequest>();
  private running = new Map<unknown, FrameRequest>();

  /** How many callbacks wait. */
  get size(): number {
    return this.waiting.size;
  }

  /**
   * Adds a callback.
   *
   * @param callback - receives the time of the frame
   * @param key - a request with the same key takes the place of the one that waits
   */
  add(callback: (time: number) => void, key: unknown = {}): Unregister {
    const request = this.waiting.get(key) ?? { callback };
    request.callback = callback;
    this.waiting.set(key, request);
    return () => {
      // A callback can take back one that is due in the same frame.
      for (const requests of [this.waiting, this.running]) {
        if (requests.get(key) === request) requests.delete(key);
      }
    };
  }

  /**
   * Runs what waits. What is added meanwhile waits for the next frame. A callback that throws does
   * not keep the others from running.
   *
   * @param time - the time of the frame
   */
  run(time: number): void {
    this.running = this.waiting;
    this.waiting = new Map();
    const errors: unknown[] = [];
    for (const [key, request] of this.running) {
      this.running.delete(key);
      try {
        untracked(() => {
          request.callback(time);
        });
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) throw errors.length === 1 ? errors[0] : new AggregateError(errors, 'Errors in one frame.');
  }
}
