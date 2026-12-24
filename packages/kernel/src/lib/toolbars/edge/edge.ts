import { notImplemented } from '../../model/stub.js';

const todo = (): never => notImplemented('WP-206');

/** The CSS transform that puts an unscaled toolbar at a point of an edge. */
export const getEdgeToolbarTransform: (
  x: number,
  y: number,
  zoom: number,
  alignX?: 'left' | 'center' | 'right',
  alignY?: 'top' | 'center' | 'bottom',
) => string = todo;
