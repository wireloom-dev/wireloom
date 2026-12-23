import type { InternalNode, NodeChange, SnapGrid, XYPosition } from '../../model/index.js';
import { notImplemented } from '../../model/stub.js';
import type { SessionProtocol, SessionState } from '../session/index.js';

const todo = (): never => notImplemented('WP-026');

/** The state of a drag session; WP-026 adds its fields. */
export type DragState = SessionState;

/** The drag session; WP-026 names its input, geometry and options. */
export const dragSession: SessionProtocol<unknown, DragState, unknown, unknown> = {
  start: todo,
  move: todo,
  end: todo,
  cancel: todo,
  tick: todo,
};

/** A step of the position pipeline of a drag. */
export type DragModifier = (position: XYPosition, nodeId: string) => XYPosition;

/** Snaps dragged positions to a grid. */
export const snapToGridModifier: (snapGrid: SnapGrid) => DragModifier = todo;

/** Moves nodes through the drag pipeline without a pointer, for arrow keys. */
export const moveNodes: (
  nodes: ReadonlyMap<string, InternalNode>,
  delta: XYPosition,
  options: unknown,
) => NodeChange[] = todo;
