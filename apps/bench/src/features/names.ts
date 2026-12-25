// The opt-in features whose cost is measured, by their name in the address (`?feature=minimap`). `none` is the flow
// without any of them, which each of the others is compared with.
export const FEATURES = [
  'none',
  'background',
  'controls',
  'minimap',
  'canvas-edges',
  'webgl-edges',
  'level-of-detail',
  'spatial-index',
  'history',
  'helper-lines',
  'lasso',
  'routing',
  'animated-edges',
  'node-toolbar',
  'node-template',
] as const;
export type Feature = (typeof FEATURES)[number];

/** Below this zoom the nodes are pictures with `level-of-detail`. A graph of 1,000 nodes is shown at 0.2. */
export const PICTURES_BELOW = 0.5;
