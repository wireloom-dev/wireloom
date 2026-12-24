import type { Provider } from '@angular/core';
import { ViewportState } from '../../contracts';
import { FLOW_BEHAVIORS } from '../../tokens';
import { provideBuiltIn } from '../../utils/extensions';
import { DefaultViewportState } from './default-viewport-state';
import { startViewport } from './start-viewport';

/** The viewport, for the scope of a flow. */
export function provideViewport(): Provider[] {
  return [
    { provide: ViewportState, useClass: DefaultViewportState },
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startViewport),
  ];
}
