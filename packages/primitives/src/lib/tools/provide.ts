import { inject, type Provider } from '@angular/core';
import { ElementTypes, FlowTools } from '../contracts';
import { AGENT_TOOLS } from '../tokens';
import { DefaultElementTypes } from './default-element-types';
import { NoFlowTools } from './no-flow-tools';

/** What agents may do with a flow: what `withAgentTools()` brings, or nothing. And which types there are to use. */
export function provideTools(): Provider[] {
  return [
    { provide: ElementTypes, useClass: DefaultElementTypes },
    {
      provide: FlowTools,
      useFactory: () => inject(AGENT_TOOLS, { optional: true })?.create() ?? new NoFlowTools(),
    },
  ];
}
