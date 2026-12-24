import { DestroyRef, inject } from '@angular/core';
import { FlowTransactions } from '@wireloom/primitives';

/** By the write path, because the services of a flow may live on in a provider and serve the next one. */
const ends = new WeakMap<FlowTransactions, AbortController>();

/**
 * A signal that aborts when the flow ends that uses these services now.
 *
 * @param transactions - the write path of the flow
 */
export function flowEnd(transactions: FlowTransactions): AbortSignal {
  let end = ends.get(transactions);
  if (!end) ends.set(transactions, (end = new AbortController()));
  return end.signal;
}

/** Ends what agents wait for together with the flow, or with the injector it is called in. */
export function endWithFlow(): void {
  const transactions = inject(FlowTransactions);
  inject(DestroyRef).onDestroy(() => {
    ends.get(transactions)?.abort();
    ends.delete(transactions);
  });
}

/**
 * Waits for work until a signal aborts.
 *
 * @param work - what to wait for. It goes on when nobody waits any more
 * @param signals - what may end the wait
 * @returns the value in an object, or `undefined` when a signal came first
 */
export async function until<T>(work: Promise<T>, signals: readonly AbortSignal[]): Promise<{ value: T } | undefined> {
  const listening: (() => void)[] = [];
  const aborted = new Promise<undefined>((resolve) => {
    for (const signal of signals) {
      const end = (): void => {
        resolve(undefined);
      };
      if (signal.aborted) end();
      signal.addEventListener('abort', end);
      listening.push(() => {
        signal.removeEventListener('abort', end);
      });
    }
  });
  try {
    return await Promise.race([aborted, work.then((value) => ({ value }))]);
  } finally {
    for (const stop of listening) stop();
  }
}
