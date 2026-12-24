import { inject, type Provider } from '@angular/core';
import { FlowClock } from '../contracts';
import { FLOW_CLOCK } from '../tokens';
import { injectIsBrowser } from '../utils/is-browser';
import { BrowserClock, ServerClock } from './clocks';

declare const ngDevMode: unknown;

/*
 * The flag is repeated here and not only in the helper, because a bundler cannot see through a call: without it
 * every browser would load the `ServerClock`.
 */

/** The clock of `withClock()` or the one of the platform, for the scope of a flow. */
export function provideClock(): Provider[] {
  return [
    {
      provide: FlowClock,
      useFactory: (): FlowClock =>
        inject(FLOW_CLOCK, { optional: true }) ??
        ((!ngDevMode && typeof ngServerMode !== 'undefined' && !ngServerMode) || injectIsBrowser()
          ? new BrowserClock()
          : new ServerClock()),
    },
  ];
}
