import type { EdgeRoute, EdgeRouter, RouteRequest } from '@wireloom/routing';

/** What goes to the worker: the edges of one moment together. */
interface RouterQuestion {
  readonly requests: readonly { readonly key: number; readonly request: RouteRequest }[];
}

/** What comes back. */
interface RouterReply {
  readonly answers: readonly RouterAnswer[];
}

type RouterAnswer =
  { readonly key: number; readonly route: EdgeRoute | null } | { readonly key: number; readonly error: string };

/** The part of a worker, or of its global scope, that carries messages. */
export interface RouterPort {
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
  readonly resolve: (route: EdgeRoute | null) => void;
  readonly reject: (error: unknown) => void;
}

/**
 * A router that runs in a worker of the application, which answers with {@link serveRouter}.
 *
 * While the worker computes, an edge keeps its way and its two ends follow the nodes. The worker starts with the first
 * edge, never on the server, and ends with the flow. Another flow with the same router starts it again.
 *
 * @param create - makes the worker. The application writes `new Worker(...)`, because its build has to see it
 *
 * @example
 * ```ts
 * const router = workerRouter(() => new Worker(new URL('./routing.worker', import.meta.url), { type: 'module' }));
 * ```
 */
export function workerRouter(create: () => Worker): EdgeRouter {
  const waiting = new Map<number, Waiting>();
  let outbox: RouterQuestion['requests'][number][] = [];
  let worker: Worker | undefined;
  let count = 0;
  let isReleased = false;

  const stop = (): void => {
    worker?.terminate();
    worker = undefined;
  };
  const fail = (error: unknown): void => {
    stop();
    const failed = [...waiting.values()];
    waiting.clear();
    for (const { reject } of failed) reject(error);
  };
  const start = (): Worker => {
    const started = create();
    started.addEventListener('message', ({ data }: MessageEvent<RouterReply>) => {
      for (const answer of data.answers) {
        const asked = waiting.get(answer.key);
        waiting.delete(answer.key);
        if ('error' in answer) asked?.reject(new Error(answer.error));
        else asked?.resolve(answer.route);
      }
      if (isReleased && waiting.size === 0) stop();
    });
    started.addEventListener('error', ({ message }) => {
      fail(new Error(message || 'The routing worker did not start.'));
    });
    return started;
  };
  const send = (): void => {
    const requests = outbox;
    outbox = [];
    try {
      worker ??= start();
      worker.postMessage({ requests } satisfies RouterQuestion);
    } catch (error) {
      fail(error);
    }
  };

  return {
    worker: true,
    route: (request) =>
      new Promise((resolve, reject) => {
        const key = (count += 1);
        isReleased = false;
        waiting.set(key, { resolve, reject });
        if (outbox.push({ key, request }) === 1) queueMicrotask(send);
      }),
    release: () => {
      isReleased = true;
      if (waiting.size === 0) stop();
    },
  };
}

/**
 * Answers {@link workerRouter}, in the file of the worker.
 *
 * @param router - finds the ways
 * @param port - the global scope of the worker by default
 *
 * @example
 * ```ts
 * // routing.worker.ts
 * serveRouter(orthogonalRouter());
 * ```
 */
export function serveRouter(router: EdgeRouter, port: RouterPort = globalThis): void {
  const answer = async ({ key, request }: RouterQuestion['requests'][number]): Promise<RouterAnswer> => {
    try {
      return { key, route: await router.route(request) };
    } catch (error) {
      return { key, error: error instanceof Error ? error.message : String(error) };
    }
  };
  port.addEventListener('message', ({ data }) => {
    void Promise.all((data as RouterQuestion).requests.map(answer)).then((answers) => {
      port.postMessage({ answers } satisfies RouterReply);
    });
  });
}
