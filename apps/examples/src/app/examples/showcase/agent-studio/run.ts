import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type Status = 'idle' | 'running' | 'waiting' | 'done';

const ANSWER =
  'I am sorry about that. Your parcel is at the depot in Hill Street: the driver could not reach your door. ' +
  'It comes again tomorrow between 9 and 12, and the shipping is on us.';

/**
 * A run of the workflow. It is played, no model is called: put your own calls in the place of `pause()` and of the
 * loop that writes the answer.
 */
@Injectable()
export class Run {
  private readonly states = signal<Record<string, Status>>({});
  /** A new run, or the end of the page, leaves the old one behind. */
  private current = 0;

  readonly answer = signal('');
  readonly busy = computed(() => Object.values(this.states()).some((status) => status === 'running'));
  readonly finished = computed(() => this.of('person') === 'done');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.current++);
  }

  of(id: string): Status {
    return this.states()[id] ?? 'idle';
  }

  async start(): Promise<void> {
    const run = ++this.current;
    this.states.set({});
    this.answer.set('');
    if (!(await this.step(run, ['message'], 500))) return;
    if (!(await this.step(run, ['sort'], 1100))) return;
    if (!(await this.step(run, ['order', 'policy'], 1300))) return;
    this.mark(['draft'], 'running');
    for (const word of ANSWER.split(/(?<= )/)) {
      await pause(55);
      if (run !== this.current) return;
      this.answer.update((text) => text + word);
    }
    this.mark(['draft'], 'done');
    this.mark(['person'], 'waiting');
  }

  approve(): void {
    this.mark(['person'], 'done');
  }

  private async step(run: number, ids: readonly string[], time: number): Promise<boolean> {
    this.mark(ids, 'running');
    await pause(time);
    if (run !== this.current) return false;
    this.mark(ids, 'done');
    return true;
  }

  private mark(ids: readonly string[], status: Status): void {
    this.states.update((states) => ({ ...states, ...Object.fromEntries(ids.map((id) => [id, status])) }));
  }
}

const pause = (time: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, time));
