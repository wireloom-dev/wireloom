import { FlowClock } from '../contracts';
import type { Unregister } from '../types';
import { noop } from '../utils/noop';
import { notImplemented } from '../utils/not-implemented';

/** The time of the browser. The default there. */
export class BrowserClock extends FlowClock {
  /** {@inheritDoc FlowClock.now} */
  override now(): number {
    return notImplemented('WP-105');
  }
  /** {@inheritDoc FlowClock.frame} */
  override frame(callback: (time: number) => void, key?: unknown): Unregister {
    return notImplemented('WP-105', callback, key);
  }
  /** {@inheritDoc FlowClock.timeout} */
  override timeout(callback: (time: number) => void, delay: number): Unregister {
    return notImplemented('WP-105', callback, delay);
  }
}

/** The time on the server: it stands still and nothing is ever called. The default there. */
export class ServerClock extends FlowClock {
  /** {@inheritDoc FlowClock.now} */
  override now(): number {
    return 0;
  }
  /** {@inheritDoc FlowClock.frame} */
  override frame(): Unregister {
    return noop;
  }
  /** {@inheritDoc FlowClock.timeout} */
  override timeout(): Unregister {
    return noop;
  }
}

/** A clock a test moves by hand, for `withClock()`. */
export class ManualClock extends FlowClock {
  /** {@inheritDoc FlowClock.now} */
  override now(): number {
    return notImplemented('WP-105');
  }
  /** {@inheritDoc FlowClock.frame} */
  override frame(callback: (time: number) => void, key?: unknown): Unregister {
    return notImplemented('WP-105', callback, key);
  }
  /** {@inheritDoc FlowClock.timeout} */
  override timeout(callback: (time: number) => void, delay: number): Unregister {
    return notImplemented('WP-105', callback, delay);
  }
  /**
   * Lets time pass and runs what is due on the way: timers when they are due, and a frame every 16
   * milliseconds.
   *
   * @param milliseconds - how long
   */
  advance(milliseconds: number): void {
    notImplemented('WP-105', milliseconds);
  }
  /** Runs one frame, 16 milliseconds later. */
  tick(): void {
    notImplemented('WP-105');
  }
}
