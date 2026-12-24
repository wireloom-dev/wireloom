/*
 * Public API of @wireloom/compute.
 */
export { injectCompute, type Compute, type ComputeOptions } from './inject-compute';
export { serveCompute } from './serve-compute';
export type { ComputeBackend, ComputePort } from './messages';
export type { ForceEdge, ForceGraph, ForceLayout, ForceNode } from './force-graph';
