import { InjectionToken, type Injector } from '@angular/core';

/**
 * All services of the flow at once, for what exists once per node, handle or edge.
 *
 * `inject()` of a service asks every element between here and the flow, and each service asks them again. An
 * element that needs four of them injects this instead, and has the services from it without a search.
 */
export const FLOW_SERVICES: InjectionToken<Injector> = new InjectionToken<Injector>('wireloom flow services');
