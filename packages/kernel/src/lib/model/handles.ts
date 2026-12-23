import type { Position } from './geometry.js';

/** Whether connections start or end at a handle. */
export type HandleType = 'source' | 'target';

/** The measured position and size of a handle, relative to its node. */
export type HandleBounds = {
  id?: string | null;
  nodeId: string;
  x: number;
  y: number;
  position: Position;
  type: HandleType;
  width: number;
  height: number;
};

/** A handle declared on `Node.handles`, so edges can be drawn before anything is measured. */
export type NodeHandle = Omit<HandleBounds, 'nodeId' | 'width' | 'height'> & {
  width?: number;
  height?: number;
};

/** The handle bounds of one node, grouped by handle type. */
export type NodeHandleBounds = {
  source: HandleBounds[] | null;
  target: HandleBounds[] | null;
};
