import { InjectionToken, type Signal } from '@angular/core';
import type { EdgeContext, NodeContext } from '../types';

/** Set by Angular, but not always before this module runs. */
declare const ngDevMode: unknown;

/** The id of the flow, provided by `wlFlow` and `<wl-flow-provider>`. */
export const FLOW_ID: InjectionToken<Signal<string>> = new InjectionToken<Signal<string>>(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom flow id' : '',
);

/** The id of the node the caller is inside, provided by `wlNode` and `wlNodeView`. */
export const NODE_ID: InjectionToken<Signal<string>> = new InjectionToken<Signal<string>>(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom node id' : '',
);

/** The node the caller is inside, provided by `wlNode` and `wlNodeView`. */
export const NODE_CONTEXT: InjectionToken<NodeContext> = new InjectionToken<NodeContext>(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom node context' : '',
);

/** The edge the caller is inside, provided by `wlEdge` and `wlEdgeView`. */
export const EDGE_CONTEXT: InjectionToken<EdgeContext> = new InjectionToken<EdgeContext>(
  typeof ngDevMode === 'undefined' || ngDevMode ? 'wireloom edge context' : '',
);
