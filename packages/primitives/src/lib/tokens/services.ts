import { InjectionToken, type Provider } from '@angular/core';
import type { EdgeLayer } from '../contracts/edge-layer';
import type { FlowClock } from '../contracts/flow-clock';
import type { AgentTools } from '../contracts/flow-tools';
import type { WireloomInstance } from '../types';

/** The clock, from `withClock()`. The nearest one wins. Optional; the platform decides otherwise. */
export const FLOW_CLOCK: InjectionToken<FlowClock> = new InjectionToken<FlowClock>('wireloom clock');

/** The layer that draws edges, from a renderer package. The nearest one wins. Optional; SVG otherwise. */
export const EDGE_LAYER: InjectionToken<EdgeLayer> = new InjectionToken<EdgeLayer>('wireloom edge layer');

/** What agents may do, from `withAgentTools()`. The nearest one wins. Without it there are no tools. */
export const AGENT_TOOLS: InjectionToken<AgentTools> = new InjectionToken<AgentTools>('wireloom agent tools');

/** The flow instance, what `injectFlow()` returns. Provided by the scope of the flow. */
export const FLOW_INSTANCE: InjectionToken<WireloomInstance> = new InjectionToken<WireloomInstance>(
  'wireloom instance',
);

/**
 * Services to use instead of the ones of the library, by contract: `{ provide: NodesState, useClass: … }`.
 * Tests use it for fakes. An application uses it when a service has no feature of
 * `provideWireloom()`, for example to send the announcements to a live region of its own.
 */
export const FLOW_OVERRIDES: InjectionToken<readonly Provider[]> = new InjectionToken<readonly Provider[]>(
  'wireloom overrides',
);
