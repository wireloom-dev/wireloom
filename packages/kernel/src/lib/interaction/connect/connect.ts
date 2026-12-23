import type { ConnectionMode, HandleRef, IsValidConnection } from '../../model/index.js';
import { notImplemented } from '../../model/stub.js';
import type { SessionProtocol, SessionState } from '../session/index.js';

const todo = (): never => notImplemented('WP-027');

/** The state of a connect session; WP-027 adds its fields. */
export type ConnectState = SessionState;

/** The connect session; WP-027 names its input, geometry and options. */
export const connectSession: SessionProtocol<unknown, ConnectState, unknown, unknown> = {
  start: todo,
  move: todo,
  end: todo,
  cancel: todo,
  tick: todo,
};

/** Whether two handles may be connected. */
export const isConnectionValid: (
  from: HandleRef & { connectable?: boolean },
  to: HandleRef & { connectable?: boolean; connectableEnd?: boolean },
  options: { connectionMode: ConnectionMode; isValidConnection?: IsValidConnection },
) => boolean = todo;
