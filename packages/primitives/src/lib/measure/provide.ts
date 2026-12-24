import type { Provider } from '@angular/core';
import { FlowMeasurer } from '../contracts';
import { DefaultFlowMeasurer } from './default-flow-measurer';

/** The measurer, for the scope of a flow. */
export function provideMeasure(): Provider[] {
  return [{ provide: FlowMeasurer, useClass: DefaultFlowMeasurer }];
}
