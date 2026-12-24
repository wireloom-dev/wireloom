import type { Provider } from '@angular/core';
import { FlowEvents } from '../../contracts';
import { DefaultFlowEvents } from './default-flow-events';

/** The event hub, for the scope of a flow. */
export function provideEvents(): Provider[] {
  return [{ provide: FlowEvents, useClass: DefaultFlowEvents }];
}
