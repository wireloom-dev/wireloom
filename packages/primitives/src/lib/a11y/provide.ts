import type { Provider } from '@angular/core';
import { FlowAnnouncer } from '../contracts';
import { DefaultFlowAnnouncer } from './default-flow-announcer';

/** The announcer, keyboard navigation and the command `selection.move`, for the scope of a flow. */
export function provideA11y(): Provider[] {
  return [{ provide: FlowAnnouncer, useClass: DefaultFlowAnnouncer }];
}
