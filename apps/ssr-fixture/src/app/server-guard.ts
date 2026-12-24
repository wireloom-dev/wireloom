import type { Provider } from '@angular/core';
import { ServerClock, injectFlowRuntime, provideFlowBehavior } from '@wireloom/core';
import { AsyncLocalStorage } from 'node:async_hooks';

/** The server and the application are two bundles, each with a copy of this file, so they meet in a global. */
const shared = globalThis as { ssrFixtureViolations?: AsyncLocalStorage<string[]> };

/**
 * What the current request did that a server must not do. Requests are rendered at the same time, so each
 * one has a list of its own; outside a request, as in a prerender, nobody writes anything down.
 */
export const violations = (shared.ssrFixtureViolations ??= new AsyncLocalStorage<string[]>());

/** Writes down what was done and who did it: the function that called the one this is called from. */
const record = (what: string): void => {
  const found = violations.getStore();
  // The first line is the message, the next two are this function and the one that calls it.
  if (found) found.push(`${what} ${new Error().stack?.split('\n')[3]?.trim() ?? ''}`);
};

/** What a server does not have, or, as `navigator`, must not ask. */
const browserGlobals = [
  'window',
  'document',
  'navigator',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'getComputedStyle',
  'matchMedia',
  'localStorage',
] as const;

/** Writes down who reads a global of the browser while a page is rendered, also with `typeof`. */
export function watchBrowserGlobals(): void {
  for (const name of browserGlobals) {
    const own = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get: () => {
        record(name);
        return own?.get ? (own.get.call(globalThis) as unknown) : (own?.value as unknown);
      },
      set: (value: unknown) => {
        Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
      },
    });
  }
}

/** Writes down what asks the clock of a flow for time, and what starts to listen. */
export function watchRuntime(): Provider[] {
  // The clock is the one every flow has on a server, so what a flow does while it is created is seen too.
  const clock = ServerClock.prototype;
  for (const request of ['frame', 'timeout'] as const) {
    const ask = clock[request].bind(clock);
    clock[request] = () => {
      record(`clock.${request}()`);
      return ask();
    };
  }
  return provideFlowBehavior(() => {
    const { input } = injectFlowRuntime();
    const attach = input.attach.bind(input);
    input.attach = (root) => {
      record('input.attach()');
      return attach(root);
    };
  });
}
