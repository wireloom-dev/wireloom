/*
 * What a handle shows while a connection is made. Ported from `deriveHandleState` and the class list
 * in xyflow packages/react/src/components/Handle/index.tsx at 510a0c407862637b4ee4e8c43ef17174e770fce0,
 * with the fix of @xyflow/react 13.1.0 for a connection of two clicks.
 */
import {
  ConnectionMode,
  type ConnectionState,
  type HandleBounds,
  type HandleRef,
  type Node,
} from '../../model/index.js';
import type { ConnectHandle } from './validity.js';

/** What handles need to know about the connection being made. A connect state is one. */
export type ConnectionProgress = Readonly<{
  /** The connection that is dragged, `initialConnection` when there is none. */
  connection: Readonly<ConnectionState<Node>>;
  /** The handle that was clicked first, while a connection is made with two clicks. */
  clickStart: HandleRef | null;
  connectionMode: ConnectionMode;
}>;

/** What a handle has to do with the connection being made. */
export type HandleConnectionFlags = Readonly<{
  /** The connection starts here. */
  connectingFrom: boolean;
  /** The connection would end here. */
  connectingTo: boolean;
  /** The connection would end here and may be made. */
  valid: boolean;
  /** This handle was clicked to start a connection. */
  clickConnecting: boolean;
  /** The handle can be used now: to start a connection, or to end the one being made. */
  connectionIndicator: boolean;
}>;

// A handle that was declared without a name has no id, a measured one has `null`.
const isSame = (handle: HandleRef, bounds: Readonly<HandleBounds> | null): boolean =>
  bounds?.nodeId === handle.nodeId && bounds.type === handle.type && (bounds.id ?? null) === handle.handleId;

/**
 * The flags of one handle, from the connection being made and that handle alone.
 *
 * @param progress - a connect state, or the same facts from elsewhere
 * @param handle - the handle and what the application allows it
 */
export function getHandleConnectionFlags(progress: ConnectionProgress, handle: ConnectHandle): HandleConnectionFlags {
  const { connection, clickStart, connectionMode } = progress;
  const { connectable = true, connectableStart = true, connectableEnd = true } = handle;
  const { inProgress, fromHandle, toHandle } = connection;
  const connectingTo = isSame(handle, toHandle);
  const clickConnecting =
    clickStart?.nodeId === handle.nodeId && clickStart.type === handle.type && clickStart.handleId === handle.handleId;
  // Only a dragged connection rules handles out. Upstream does not look at the first click here.
  const canEndHere =
    !inProgress ||
    (connectionMode === ConnectionMode.Strict
      ? fromHandle.type !== handle.type
      : fromHandle.nodeId !== handle.nodeId || (fromHandle.id ?? null) !== handle.handleId);
  return {
    connectingFrom: isSame(handle, fromHandle),
    connectingTo,
    valid: connectingTo && connection.isValid === true,
    clickConnecting,
    connectionIndicator:
      connectable && canEndHere && (inProgress || clickStart ? connectableEnd || clickConnecting : connectableStart),
  };
}
