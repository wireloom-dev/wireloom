import type { Provider } from '@angular/core';
import { ViewportState } from '../../contracts';
import { DefaultViewportState } from './default-viewport-state';

/** The viewport, for the scope of a flow. */
export function provideViewport(): Provider[] {
  return [{ provide: ViewportState, useClass: DefaultViewportState }];
}
