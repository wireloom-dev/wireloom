import type { ForceTask } from './force';

/** What the arithmetic runs in: WebAssembly, or JavaScript where the browser or its security policy has none. */
export type ComputeBackend = 'wasm' | 'js';

/** Where the bodies of a {@link ForceTask} are in the end. */
export interface ForceAnswer {
  readonly x: Float64Array<ArrayBuffer>;
  readonly y: Float64Array<ArrayBuffer>;
  readonly backend: ComputeBackend;
}

/** What goes to the worker. */
export interface ComputeRequest {
  readonly id: number;
  readonly force: ForceTask;
}

/** What comes back. */
export type ComputeResponse =
  { readonly id: number; readonly answer: ForceAnswer } | { readonly id: number; readonly error: string };

/** The part of a worker, or of its global scope, that carries messages. */
export interface ComputePort {
  /**
   * Sends a message to the other side.
   *
   * @param message - plain data
   * @param options - what is handed over instead of copied
   */
  postMessage(message: unknown, options?: { transfer: ArrayBuffer[] }): void;
  /**
   * Hears the other side.
   *
   * @param type - messages
   * @param listener - receives each one
   */
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
}
