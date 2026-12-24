import type { Provider } from '@angular/core';
import { FlowTools } from '../contracts';
import { DefaultFlowTools } from './default-flow-tools';

/** The tool catalogue and the commands `graph.*`, `selection.get`, `selection.set` and `viewport.get`, for the scope of a flow. */
export function provideTools(): Provider[] {
  return [{ provide: FlowTools, useClass: DefaultFlowTools }];
}
