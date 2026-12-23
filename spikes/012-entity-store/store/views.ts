// Views without a DOM: one live reactive consumer per rendered entity, run like a view refresh, which is
// to say only when something it read has changed. Used by the specs and by the benchmark.
import { createWatch, type Watch } from '@angular/core/primitives/signals';
import type { EntityStore } from './model';

export class Views {
  /** How often any view executed. */
  runs = 0;
  readonly ran: string[] = [];
  private readonly watches: Watch[] = [];
  private queue: Watch[] = [];
  private sink: unknown;

  constructor(private readonly record = false) {}

  node(store: EntityStore, id: string): void {
    this.add(`node:${id}`, () => {
      this.sink = store.node(id);
      this.sink = store.geometry(id);
    });
  }

  edge(store: EntityStore, id: string): void {
    this.add(`edge:${id}`, () => {
      this.sink = store.endpoints(id);
    });
  }

  /** The change detection of a frame. */
  flush(): void {
    const queue = this.queue;
    this.queue = [];
    for (const watch of queue) watch.run();
  }

  destroy(): void {
    for (const watch of this.watches) watch.destroy();
    this.watches.length = 0;
    this.queue = [];
  }

  private add(key: string, read: () => void): void {
    const watch = createWatch(
      () => {
        this.runs++;
        if (this.record) this.ran.push(key);
        read();
      },
      (dirty) => this.queue.push(dirty),
      false,
    );
    this.watches.push(watch);
    watch.run();
  }
}
