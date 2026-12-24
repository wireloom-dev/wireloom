/*
 * Public API of @wireloom/plugins/animation.
 */
export { AnimatedEdge, type AnimatedEdgeData } from './animated-edge';
export { easeBackOut, easeCubicIn, easeCubicOut, easeLinear, easeSineInOut } from './easings';
export { injectNodeAnimation } from './inject-node-animation';
export type { NodeAnimation, NodeAnimationOptions, NodeTarget } from './node-animation';
export { WlAlongPath } from './wl-along-path';
