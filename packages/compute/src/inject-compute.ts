import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, PLATFORM_ID, inject, signal, type Signal } from '@angular/core';
import { toForceLayout, toForceTask, type ForceGraph, type ForceLayout } from './force-graph';
import type { ForceTask } from './force';
import { ComputeWorker, type RunningTask } from './compute-worker';
import type { ComputeBackend } from './messages';

/** How `injectCompute()` computes. */
export interface ComputeOptions {
  /**
   * Makes the worker, which answers with `serveCompute()`. The application writes `new Worker(...)`, because its
   * build has to see it.
   *
   * @default none: everything is computed in the page, which does not answer meanwhile. For small graphs and tests
   */
  readonly worker?: () => Worker;
}

/** Heavy arithmetic for a flow, away from the page. */
export interface Compute {
  /** What the last answer was computed in, or `undefined` before the first one. The numbers are the same in both. */
  readonly backend: Signal<ComputeBackend | undefined>;
  /**
   * Arranges a graph: linked nodes pull, all nodes push, and they keep a distance.
   *
   * The result is the same for the same graph. On the server the nodes stay where they are.
   *
   * @param graph - the nodes and the edges
   * @param signal - when it is aborted, the promise rejects with its reason and the work stops
   * @returns the places of the nodes. It rejects when the worker fails, and with an `AbortError` when the caller of
   *   `injectCompute()` is destroyed
   */
  forceLayout(graph: ForceGraph, signal?: AbortSignal): Promise<ForceLayout>;
}

/** Computes in the page. It cannot be stopped. */
const runHere = (force: ForceTask): RunningTask => ({
  answer: import('./force-kernel').then(({ runForce }) => runForce(force)),
  drop: () => undefined,
});

/**
 * Kernels for heavy arithmetic, in WebAssembly where there is any and in JavaScript with the same results where
 * there is none. They run in a worker of the application, which answers with `serveCompute()`.
 *
 * Nothing is loaded and no worker starts before the first task. The worker ends with the caller. On the server
 * nothing starts at all.
 *
 * Call it in an injection context.
 *
 * @param options - the worker
 *
 * @example
 * ```ts
 * const compute = injectCompute({
 *   worker: () => new Worker(new URL('./compute.worker', import.meta.url), { type: 'module' }),
 * });
 * const layout = injectAutoLayout({
 *   engine: { layout: (graph, signal) => compute.forceLayout(graph, signal) },
 * });
 * ```
 */
export function injectCompute({ worker }: ComputeOptions = {}): Compute {
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  const backend = signal<ComputeBackend | undefined>(undefined);
  const remote = worker && new ComputeWorker(worker);
  const destroyed = new AbortController();
  inject(DestroyRef).onDestroy(() => {
    destroyed.abort();
    remote?.stop();
  });

  return {
    backend: backend.asReadonly(),
    forceLayout: async (graph, taken) => {
      if (!isBrowser) return { positions: graph.nodes.map(({ id, x, y }) => ({ id, x, y })) };
      const signals = taken ? [destroyed.signal, taken] : [destroyed.signal];
      for (const each of signals) each.throwIfAborted();
      const force = toForceTask(graph);
      const task = remote ? remote.run(force) : runHere(force);
      const settled = new AbortController();
      const stopped = new Promise<never>((_, reject) => {
        for (const each of signals) {
          each.addEventListener(
            'abort',
            () => {
              task.drop();
              reject(each.reason as Error);
            },
            { signal: settled.signal },
          );
        }
      });
      try {
        const { x, y, backend: used } = await Promise.race([task.answer, stopped]);
        backend.set(used);
        return toForceLayout(graph, x, y);
      } finally {
        settled.abort();
      }
    },
  };
}
