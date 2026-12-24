import { inject, type Provider } from '@angular/core';
import { FlowTools } from '../contracts';
import { AGENT_TOOLS } from '../tokens';
import { NoFlowTools } from './no-flow-tools';

/** What agents may do with a flow: what `withAgentTools()` brings, or nothing. */
export function provideTools(): Provider[] {
  return [
    {
      provide: FlowTools,
      useFactory: () => inject(AGENT_TOOLS, { optional: true })?.create() ?? new NoFlowTools(),
    },
  ];
}
