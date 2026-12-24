import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject, type Provider } from '@angular/core';
import { FlowClock } from '../contracts';
import { FLOW_CLOCK } from '../tokens';
import { BrowserClock, ServerClock } from './clocks';

/** The clock of `withClock()` or the one of the platform, for the scope of a flow. */
export function provideClock(): Provider[] {
  return [
    {
      provide: FlowClock,
      useFactory: (): FlowClock =>
        inject(FLOW_CLOCK, { optional: true }) ??
        (isPlatformBrowser(inject(PLATFORM_ID)) ? new BrowserClock() : new ServerClock()),
    },
  ];
}
