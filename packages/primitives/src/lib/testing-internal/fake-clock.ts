import { FlowClock } from '../contracts';
import type { Unregister } from '../types';

interface Due {
  readonly at: number;
  readonly key: unknown;
  callback: (time: number) => void;
}

/** Time a test moves by hand. A frame is due every 16 milliseconds. */
export class FakeClock extends FlowClock {
  private time = 0;
  private due: Due[] = [];

  override now(): number {
    return this.time;
  }
  override frame(callback: (time: number) => void, key?: unknown): Unregister {
    const same = key === undefined ? undefined : this.due.find((entry) => entry.key === key);
    if (same) {
      same.callback = callback;
      return this.remover(same);
    }
    return this.add({ at: (Math.floor(this.time / 16) + 1) * 16, key, callback });
  }
  override timeout(callback: (time: number) => void, delay: number): Unregister {
    return this.add({ at: this.time + delay, key: undefined, callback });
  }

  /** Lets time pass and runs what is due on the way. */
  advance(milliseconds: number): void {
    const end = this.time + milliseconds;
    for (;;) {
      const next = this.due.reduce<Due | undefined>(
        (first, entry) => (first && first.at <= entry.at ? first : entry),
        undefined,
      );
      if (!next || next.at > end) break;
      this.time = next.at;
      this.remover(next)();
      next.callback(this.time);
    }
    this.time = end;
  }

  /** How many callbacks wait. */
  get waiting(): number {
    return this.due.length;
  }

  private add(entry: Due): Unregister {
    this.due.push(entry);
    return this.remover(entry);
  }
  private remover(entry: Due): Unregister {
    return () => {
      this.due = this.due.filter((other) => other !== entry);
    };
  }
}
