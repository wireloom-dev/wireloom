import type { ForceTask } from './force';
import type { ComputeRequest, ComputeResponse, ForceAnswer } from './messages';

/** A task that is computed somewhere. */
export interface RunningTask {
  readonly answer: Promise<ForceAnswer>;
  /** Nobody waits for the answer any more. */
  drop(): void;
}

interface Waiting {
  readonly resolve: (answer: ForceAnswer) => void;
  readonly reject: (reason: unknown) => void;
}

/** One worker, from the first task on, and everybody who waits for it. */
export class ComputeWorker {
  private readonly waiting = new Map<number, Waiting>();
  private worker: Worker | undefined;
  private count = 0;

  constructor(private readonly create: () => Worker) {}

  run(force: ForceTask): RunningTask {
    const id = (this.count += 1);
    const answer = new Promise<ForceAnswer>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
    });
    try {
      this.worker ??= this.start();
      const { x, y, radius, free, source, target, length, strength, bias } = force;
      const transfer = [x, y, radius, free, source, target, length, strength, bias].map(({ buffer }) => buffer);
      this.worker.postMessage({ id, force } satisfies ComputeRequest, { transfer });
    } catch (error) {
      this.fail(error);
    }
    return {
      answer,
      drop: () => {
        // A worker that computes hears nothing, so the only way to stop it is to end it.
        if (this.waiting.delete(id) && this.waiting.size === 0) this.stop();
      },
    };
  }

  /** Ends the worker. The next task gets a new one. */
  stop(): void {
    this.worker?.terminate();
    this.worker = undefined;
  }

  private start(): Worker {
    const worker = this.create();
    worker.addEventListener('message', ({ data }: MessageEvent<ComputeResponse>) => {
      const asked = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if ('error' in data) asked?.reject(new Error(data.error));
      else asked?.resolve(data.answer);
    });
    worker.addEventListener('error', ({ message }) => {
      this.fail(new Error(message || 'The compute worker did not start.'));
    });
    return worker;
  }

  private fail(reason: unknown): void {
    this.stop();
    const failed = [...this.waiting.values()];
    this.waiting.clear();
    for (const { reject } of failed) reject(reason);
  }
}
