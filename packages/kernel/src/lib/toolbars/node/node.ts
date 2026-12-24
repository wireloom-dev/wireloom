import type { Align, Position, Rect, Viewport } from '../../model/index.js';
import { notImplemented } from '../../model/stub.js';

const todo = (): never => notImplemented('WP-205');

/** The CSS transform that puts an unscaled toolbar beside a rectangle of the flow. */
export const getNodeToolbarTransform: (
  nodeRect: Rect,
  viewport: Viewport,
  position: Position,
  offset: number,
  align: Align,
) => string = todo;
