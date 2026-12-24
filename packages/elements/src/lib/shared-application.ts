import { createApplication } from '@angular/platform-browser';
import { provideWireloom } from '@wireloom/core';
import type { WireloomElementOptions } from './types';

/** An Angular application without a component of its own. */
export type Application = Awaited<ReturnType<typeof createApplication>>;

/** One application for all elements of a name. It starts with the first one in the page and ends with the last. */
export class SharedApplication {
  private running: Promise<Application> | undefined;
  private users = 0;

  constructor(private readonly options: WireloomElementOptions) {}

  /** Counts an element in. */
  enter(): Promise<Application> {
    const { features = [], providers = [] } = this.options;
    this.users += 1;
    this.running ??= createApplication({ providers: [provideWireloom(...features), ...providers] });
    return this.running;
  }

  /** Counts an element out. */
  async leave(): Promise<void> {
    this.users -= 1;
    if (this.users > 0) return;
    const { running } = this;
    this.running = undefined;
    (await running)?.destroy();
  }
}
