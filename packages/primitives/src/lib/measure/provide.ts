import { inject, type Provider } from '@angular/core';
import { FlowMeasurer } from '../contracts';
import { FLOW_BEHAVIORS } from '../tokens';
import { provideBuiltIn } from '../utils/extensions';
import { DefaultFlowMeasurer } from './default-flow-measurer';

/** The measurer, for the scope of a flow. */
export function provideMeasure(): Provider[] {
  return [
    { provide: FlowMeasurer, useClass: DefaultFlowMeasurer },
    // It starts with the flow, because it also passes on the size that the inputs declare, and on
    // the server nothing else asks for it.
    provideBuiltIn(FLOW_BEHAVIORS, () => () => {
      inject(FlowMeasurer);
    }),
  ];
}
