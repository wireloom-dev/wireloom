import type { StorageAdapter } from './snapshot';

/** Where something is stored. */
export interface Target {
  readonly key: string;
  readonly adapter: StorageAdapter;
}

interface Job {
  readonly target: Target;
  /** Never rejects. */
  work: () => Promise<boolean>;
  readonly done: Promise<boolean>;
  readonly finish: (result: boolean) => void;
}

const isSame = (one: Target, other: Target): boolean => one.key === other.key && one.adapter === other.adapter;

/**
 * Does one thing after the other, so that a slow storage never ends up with an older snapshot than the last one. What
 * waits for the same place is replaced by what comes later.
 */
export class WorkQueue {
  private readonly waiting: Job[] = [];
  private running: Promise<void> | undefined;

  /**
   * Adds work. It starts at once when nothing else runs.
   *
   * @param target - the place it is about
   * @param work - never rejects
   * @returns the result of this work, or of the one that has replaced it
   */
  add(target: Target, work: () => Promise<boolean>): Promise<boolean> {
    const same = this.waiting.find((job) => isSame(job.target, target));
    if (same) {
      same.work = work;
      return same.done;
    }
    let finish: Job['finish'] = () => undefined;
    const done = new Promise<boolean>((resolve) => {
      finish = resolve;
    });
    this.waiting.push({ target, work, done, finish });
    this.running ??= this.run();
    return done;
  }

  /** Resolves when nothing runs any more, `undefined` when that is so now. */
  idle(): Promise<void> | undefined {
    return this.running;
  }

  /** Starts everything that waits, because there may be no later. */
  hurry(): void {
    for (const { work, finish } of this.waiting.splice(0)) void work().then(finish);
  }

  private async run(): Promise<void> {
    for (let job = this.waiting.shift(); job; job = this.waiting.shift()) job.finish(await job.work());
    // In the same step as the last look at the list, so that nothing is added in between and forgotten.
    this.running = undefined;
  }
}
