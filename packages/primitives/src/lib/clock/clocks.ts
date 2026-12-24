import { untracked } from '@angular/core';
import { FlowClock } from '../contracts';
import type { Unregister } from '../types';
import { noop } from '../utils/noop';
import { FrameQueue } from './frame-queue';

/** The time of the browser. The default there. */
export class BrowserClock extends FlowClock {
  private readonly frames = new FrameQueue();
  private handle: number | undefined;
  private latest = 0;

  /** {@inheritDoc FlowClock.now} */
  override now(): number {
    return this.reach(performance.now());
  }
  /** {@inheritDoc FlowClock.frame} */
  override frame(callback: (time: number) => void, key?: unknown): Unregister {
    const remove = this.frames.add(callback, key);
    // eslint-disable-next-line wl/fenced-browser-globals -- the server has the ServerClock
    this.handle ??= requestAnimationFrame((time) => {
      this.handle = undefined;
      this.frames.run(this.reach(time));
    });
    return () => {
      remove();
      if (this.frames.size > 0 || this.handle === undefined) return;
      // eslint-disable-next-line wl/fenced-browser-globals -- the server has the ServerClock
      cancelAnimationFrame(this.handle);
      this.handle = undefined;
    };
  }
  /** {@inheritDoc FlowClock.timeout} */
  override timeout(callback: (time: number) => void, delay: number): Unregister {
    const handle = setTimeout(() => {
      callback(this.now());
    }, delay);
    return () => {
      clearTimeout(handle);
    };
  }

  /** The time of a frame is the one of its start, which can be before the last answer of `now()`. */
  private reach(time: number): number {
    this.latest = Math.max(this.latest, time);
    return this.latest;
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

/** Milliseconds between two frames of a {@link ManualClock}. */
const FRAME = 16;

interface Timer {
  readonly at: number;
  readonly callback: (time: number) => void;
}

/**
 * A clock a test moves by hand, for `withClock()`.
 *
 * @example
 * ```ts
 * const clock = new ManualClock();
 * TestBed.configureTestingModule({ providers: [provideWireloom(withClock(clock))] });
 * // ... start something that takes 300 milliseconds
 * clock.advance(300);
 * ```
 */
export class ManualClock extends FlowClock {
  private readonly frames = new FrameQueue();
  private readonly timers = new Set<Timer>();
  private time = 0;

  /**
   * What a browser would have been asked for: one frame for all callbacks that wait for it, and one
   * timer per timeout. 0 when nothing is going on.
   */
  get scheduled(): number {
    return (this.frames.size > 0 ? 1 : 0) + this.timers.size;
  }

  /** {@inheritDoc FlowClock.now} */
  override now(): number {
    return this.time;
  }
  /** {@inheritDoc FlowClock.frame} */
  override frame(callback: (time: number) => void, key?: unknown): Unregister {
    return this.frames.add(callback, key);
  }
  /** {@inheritDoc FlowClock.timeout} */
  override timeout(callback: (time: number) => void, delay: number): Unregister {
    const timer: Timer = { at: this.time + Math.max(0, delay), callback };
    this.timers.add(timer);
    return () => {
      this.timers.delete(timer);
    };
  }
  /**
   * Lets time pass and runs what is due on the way: timers when they are due, a frame every 16
   * milliseconds, and a frame at the end, so that what takes this long is over afterwards.
   *
   * @param milliseconds - how long
   */
  advance(milliseconds: number): void {
    const end = this.time + Math.max(0, milliseconds);
    const frameAfter = (time: number) =>
      time < end ? Math.min((Math.floor(time / FRAME) + 1) * FRAME, end) : Infinity;
    let frame = frameAfter(this.time);
    for (;;) {
      const waiting = this.frames.size > 0;
      const timer = this.nextTimer();
      if (timer && timer.at <= end && (timer.at <= frame || !waiting)) {
        this.runTimer(timer);
        // No frame was wanted until now, so the grid goes on from here.
        if (timer.at > frame) frame = Math.min(frameAfter(timer.at), end);
      } else if (waiting && frame <= end) {
        this.time = frame;
        this.frames.run(frame);
        frame = frameAfter(frame);
      } else break;
    }
    this.time = end;
  }
  /** Runs one frame, 16 milliseconds later, and the timers that are due until then. */
  tick(): void {
    const end = this.time + FRAME;
    for (let timer = this.nextTimer(); timer && timer.at <= end; timer = this.nextTimer()) this.runTimer(timer);
    this.time = end;
    this.frames.run(end);
  }

  private nextTimer(): Timer | undefined {
    let next: Timer | undefined;
    for (const timer of this.timers) if (!next || timer.at < next.at) next = timer;
    return next;
  }
  private runTimer(timer: Timer): void {
    this.timers.delete(timer);
    this.time = timer.at;
    untracked(() => {
      timer.callback(timer.at);
    });
  }
}
