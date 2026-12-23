import { notImplemented } from '../../model/stub.js';
import type { SessionProtocol, SessionState } from '../session/index.js';

const todo = (): never => notImplemented('WP-028');

/** The state of a select session; WP-028 adds its fields. */
export type SelectState = SessionState;

/** The select session; WP-028 names its input, geometry and options. */
export const selectSession: SessionProtocol<unknown, SelectState, unknown, unknown> = {
  start: todo,
  move: todo,
  end: todo,
  cancel: todo,
  tick: todo,
};
