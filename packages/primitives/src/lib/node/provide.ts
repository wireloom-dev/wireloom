import type { Provider } from '@angular/core';
import { FLOW_BEHAVIORS } from '../tokens';
import { provideBuiltIn } from '../utils/extensions';
import { startNodeEvents } from './node-events';

/** The outputs about nodes, for the scope of a flow. */
export function provideNodeEvents(): Provider[] {
  return provideBuiltIn(FLOW_BEHAVIORS, () => startNodeEvents);
}
