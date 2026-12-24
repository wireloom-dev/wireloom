// Types only: the application imports ELK, so that its code is where the application wants it.
import type { ELK } from 'elkjs/lib/elk-api';
import type { LayoutDirection, LayoutEngine } from '@wireloom/layout';

const DIRECTIONS: Record<LayoutDirection, string> = { TB: 'DOWN', LR: 'RIGHT', BT: 'UP', RL: 'LEFT' };

/** How {@link elkEngine} gets ELK, and what ELK is told besides the options every engine has. */
export interface ElkEngineOptions {
  /**
   * Makes ELK, with a worker or without one. It is called for the first layout, and again after a layout that
   * was taken back: the only way to stop ELK is to end its worker.
   */
  readonly elk: () => ELK | Promise<ELK>;
  /**
   * Layout options of ELK for the graph, such as `{ 'elk.algorithm': 'mrtree' }`. They win over what the adapter
   * sets itself.
   */
  readonly layoutOptions?: Readonly<Record<string, string>>;
}

/**
 * A layered layout with ELK, or any other algorithm of `elkjs`. In a worker it does not block the page.
 *
 * A new layout of a graph that has changed keeps the order the nodes have in their layers.
 *
 * @param options - how to make ELK, and its layout options
 *
 * @example
 * ```ts
 * import ELK from 'elkjs/lib/elk-api';
 *
 * const engine = elkEngine({
 *   elk: () => new ELK({ workerFactory: () => new Worker(new URL('./elk.worker', import.meta.url)) }),
 * });
 * ```
 */
export function elkEngine({ elk: create, layoutOptions = {} }: ElkEngineOptions): LayoutEngine {
  let elk: Promise<ELK> | undefined;
  let running = 0;

  const stop = (): void => {
    void elk?.then((made) => {
      made.terminateWorker();
    });
    elk = undefined;
  };

  return {
    layout: async ({ nodes, edges, direction, nodeSpacing, layerSpacing, incremental }, signal) => {
      const used = (elk ??= Promise.resolve(create()));
      running += 1;
      const ended = new AbortController();
      signal.addEventListener(
        'abort',
        () => {
          ended.abort();
          running -= 1;
          // Another flow may wait for the same worker.
          if (running === 0) stop();
        },
        { once: true, signal: ended.signal },
      );
      try {
        const graph = await (
          await used
        ).layout({
          id: '',
          layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': DIRECTIONS[direction],
            'elk.spacing.nodeNode': String(nodeSpacing),
            'elk.layered.spacing.nodeNodeBetweenLayers': String(layerSpacing),
            ...(incremental && { 'elk.layered.crossingMinimization.semiInteractive': 'true' }),
            ...layoutOptions,
          },
          children: nodes.map(({ id, width, height, x, y }) => ({
            id,
            width,
            height,
            ...(incremental && { x, y, layoutOptions: { 'elk.position': `(${String(x)},${String(y)})` } }),
          })),
          edges: edges.map(({ id, source, target }) => ({ id, sources: [source], targets: [target] })),
        });
        return { positions: (graph.children ?? []).map(({ id, x = 0, y = 0 }) => ({ id, x, y })) };
      } catch (error) {
        // What comes out of the worker is a copy of an error.
        throw error instanceof Error ? error : new Error(String((error as { message?: unknown }).message));
      } finally {
        if (!ended.signal.aborted) {
          ended.abort();
          running -= 1;
        }
      }
    },
    release: () => {
      if (running === 0) stop();
    },
  };
}
