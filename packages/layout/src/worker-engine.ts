import type { LayoutEngine, LayoutGraph, LayoutResult } from './layout-engine';

/** What goes to the worker. */
interface LayoutRequest {
  readonly id: number;
  readonly graph: LayoutGraph;
}

/** What comes back. */
type LayoutResponse =
  { readonly id: number; readonly result: LayoutResult } | { readonly id: number; readonly error: string };

/** The part of a worker, or of its global scope, that carries messages. */
export interface LayoutPort {
  /**
   * Sends a message to the other side.
   *
   * @param message - plain data
   */
  postMessage(message: unknown): void;
  /**
   * Hears the other side.
   *
   * @param type - messages
   * @param listener - receives each one
   */
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
}

interface Waiting {
  readonly resolve: (result: LayoutResult) => void;
  readonly reject: (error: unknown) => void;
}

/**
 * An engine that runs in a worker of the application, which answers with {@link serveLayout}.
 *
 * The worker starts with the first layout and is kept for the next. A layout nobody waits for any more ends with
 * the worker, unless another flow waits for the same one.
 *
 * @param create - makes the worker. The application writes `new Worker(...)`, because its build has to see it
 *
 * @example
 * ```ts
 * const engine = workerEngine(() => new Worker(new URL('./layout.worker', import.meta.url), { type: 'module' }));
 * ```
 */
export function workerEngine(create: () => Worker): LayoutEngine {
  const waiting = new Map<number, Waiting>();
  let worker: Worker | undefined;
  let count = 0;

  const stop = (): void => {
    worker?.terminate();
    worker = undefined;
  };
  const fail = (message: string): void => {
    stop();
    const failed = [...waiting.values()];
    waiting.clear();
    for (const { reject } of failed) reject(new Error(message));
  };
  const start = (): Worker => {
    const started = create();
    started.addEventListener('message', ({ data }: MessageEvent<LayoutResponse>) => {
      const asked = waiting.get(data.id);
      waiting.delete(data.id);
      if ('error' in data) asked?.reject(new Error(data.error));
      else asked?.resolve(data.result);
    });
    started.addEventListener('error', ({ message }) => {
      fail(message || 'The layout worker did not start.');
    });
    return started;
  };

  return {
    layout: (graph, signal) =>
      new Promise((resolve, reject) => {
        const id = (count += 1);
        worker ??= start();
        waiting.set(id, { resolve, reject });
        signal.addEventListener(
          'abort',
          () => {
            // A worker that computes hears nothing, so the only way to stop it is to end it.
            if (waiting.delete(id) && waiting.size === 0) stop();
          },
          { once: true },
        );
        worker.postMessage({ id, graph } satisfies LayoutRequest);
      }),
    release: () => {
      if (waiting.size === 0) stop();
    },
  };
}

/**
 * Answers {@link workerEngine}, in the file of the worker.
 *
 * @param engine - lays the graphs out
 * @param port - the global scope of the worker by default
 *
 * @example
 * ```ts
 * // layout.worker.ts
 * serveLayout(dagreEngine());
 * ```
 */
export function serveLayout(engine: LayoutEngine, port: LayoutPort = globalThis): void {
  // Nobody takes a layout back here: `workerEngine()` ends the worker instead.
  const { signal } = new AbortController();
  const answer = async ({ id, graph }: LayoutRequest): Promise<LayoutResponse> => {
    try {
      return { id, result: await engine.layout(graph, signal) };
    } catch (error) {
      return { id, error: error instanceof Error ? error.message : String(error) };
    }
  };
  port.addEventListener('message', ({ data }) => {
    void answer(data as LayoutRequest).then((response) => {
      port.postMessage(response);
    });
  });
}
