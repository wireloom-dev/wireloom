import { InjectionToken, type Signal } from '@angular/core';
import type { EdgeContext, EntityOrigin, NodeContext } from '../types';

/** The id of the flow, provided by `wlFlow` and `<wl-flow-provider>`. */
export const FLOW_ID: InjectionToken<Signal<string>> = new InjectionToken<Signal<string>>('wireloom flow id');

/** The id of the node the caller is inside, provided by `wlNode`. */
export const NODE_ID: InjectionToken<Signal<string>> = new InjectionToken<Signal<string>>('wireloom node id');

/** The node the caller is inside, provided by `wlNode`. */
export const NODE_CONTEXT: InjectionToken<NodeContext> = new InjectionToken<NodeContext>('wireloom node context');

/** The edge the caller is inside, provided by `wlEdge`. */
export const EDGE_CONTEXT: InjectionToken<EdgeContext> = new InjectionToken<EdgeContext>('wireloom edge context');

/**
 * What `wlNode` or `wlEdge` on this element does. `array`: it shows an entity that is already in the
 * state; a renderer provides that. `directive`: it defines the entity; the default.
 */
export const ENTITY_ORIGIN: InjectionToken<EntityOrigin> = new InjectionToken<EntityOrigin>('wireloom entity origin', {
  factory: () => 'directive',
});
