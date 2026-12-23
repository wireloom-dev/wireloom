import { notImplemented } from '../../model/stub.js';
import type { SessionProtocol, SessionState } from '../session/index.js';

const todo = (): never => notImplemented('WP-030');

/** The state of a panzoom session; WP-030 adds its fields. */
export type PanZoomState = SessionState;

/** The panzoom session; WP-030 names its input, geometry and options. */
export const panZoomSession: SessionProtocol<unknown, PanZoomState, unknown, unknown> = {
  start: todo,
  move: todo,
  end: todo,
  cancel: todo,
  tick: todo,
};
