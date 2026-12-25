/*
 * Public API of @wireloom/routing.
 */
export type { EdgeRoute, EdgeRouter, RouteObstacle, RouteRequest } from './edge-router';
export { orthogonalRouter, type OrthogonalRouterOptions } from './orthogonal-router';
export { withEdgeRouting, type EdgeRoutingOptions } from './flow-routing';
export { routedEdgePath } from './routed-edge-path';
export type { RoutePoint } from './bridges';
