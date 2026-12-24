import type { Provider } from '@angular/core';
import { FLOW_BEHAVIORS } from '../tokens';
import { provideBuiltIn } from '../utils/extensions';
import { startPaneEvents } from './pane-events';

/** The outputs about the pane, for the scope of a flow. */
export function providePaneEvents(): Provider[] {
  return provideBuiltIn(FLOW_BEHAVIORS, () => startPaneEvents);
}
