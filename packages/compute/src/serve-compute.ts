import type { ComputePort, ComputeRequest, ComputeResponse } from './messages';

/**
 * Answers `injectCompute()`, in the file of the worker.
 *
 * @param port - the global scope of the worker by default
 *
 * @example
 * ```ts
 * // compute.worker.ts
 * import { serveCompute } from '@wireloom/compute';
 *
 * serveCompute();
 * ```
 */
export function serveCompute(port: ComputePort = globalThis): void {
  const answer = async ({ id, force }: ComputeRequest): Promise<void> => {
    try {
      const { runForce } = await import('./force-kernel');
      const result = await runForce(force);
      const response: ComputeResponse = { id, answer: result };
      port.postMessage(response, { transfer: [result.x.buffer, result.y.buffer] });
    } catch (error) {
      const response: ComputeResponse = { id, error: error instanceof Error ? error.message : String(error) };
      port.postMessage(response);
    }
  };
  port.addEventListener('message', ({ data }) => {
    void answer(data as ComputeRequest);
  });
}
