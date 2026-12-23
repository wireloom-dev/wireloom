import { notImplemented } from '../../model/stub.js';
import type { SessionProtocol, SessionState } from '../session/index.js';

const todo = (): never => notImplemented('WP-029');

/** The state of a resize session; WP-029 adds its fields. */
export type ResizeState = SessionState;

/** The resize session; WP-029 names its input, geometry and options. */
export const resizeSession: SessionProtocol<unknown, ResizeState, unknown, unknown> = {
  start: todo,
  move: todo,
  end: todo,
  cancel: todo,
  tick: todo,
};
