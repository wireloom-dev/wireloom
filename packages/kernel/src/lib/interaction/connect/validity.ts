/*
 * Which handles may be connected. Ported from the handle check of xyflow
 * packages/system/src/xyhandle/XYHandle.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0, which reads
 * the same facts from class names and data attributes.
 */
import { ConnectionMode, type Connection, type HandleRef, type Position } from '../../model/index.js';

/** A handle and what the application allows it. A flag that is left out counts as `true`. */
export type ConnectHandle = HandleRef &
  Readonly<{
    /** The side of the node, the one of the measured handle by default. */
    position?: Position | undefined;
    /** Whether the handle can be connected at all. */
    connectable?: boolean | undefined;
    /** Whether a connection may start here. */
    connectableStart?: boolean | undefined;
    /** Whether a connection may end here. */
    connectableEnd?: boolean | undefined;
  }>;

/**
 * The connection between two handles. The handle it was started at is the target when it is a target
 * handle, so both directions give the same connection.
 */
export function connectionBetween(from: HandleRef, to: HandleRef): Connection {
  const [source, target] = from.type === 'target' ? [to, from] : [from, to];
  return {
    source: source.nodeId,
    sourceHandle: source.handleId,
    target: target.nodeId,
    targetHandle: target.handleId,
  };
}

/**
 * Whether two handles may be connected. This is every rule there is:
 *
 * 1. Both handles are connectable, and the second one as an end.
 * 2. In strict mode one is a source and the other a target. In loose mode they are two handles: on
 *    different nodes or with different ids. The type is not compared then.
 * 3. The application agrees. It is asked last, and only about a connection the other rules allow.
 *
 * Two handles of one node may be connected.
 *
 * @param from - the handle the connection starts at
 * @param to - the handle it would end at
 * @param options - the connection mode and the check of the application
 * @example
 * ```ts
 * const from = { nodeId: 'a', handleId: null, type: 'source' } as const;
 * const to = { nodeId: 'b', handleId: null, type: 'source' } as const;
 * isConnectionValid(from, to, { connectionMode: 'strict' }); // false
 * isConnectionValid(from, to, { connectionMode: 'loose' }); // true
 * ```
 */
export function isConnectionValid(
  from: HandleRef & Pick<ConnectHandle, 'connectable'>,
  to: HandleRef & Pick<ConnectHandle, 'connectable' | 'connectableEnd'>,
  options: Readonly<{
    connectionMode: ConnectionMode;
    isValidConnection?: ((connection: Connection) => boolean) | undefined;
  }>,
): boolean {
  if (from.connectable === false || to.connectable === false || to.connectableEnd === false) return false;
  const isAllowed =
    options.connectionMode === ConnectionMode.Strict
      ? from.type !== to.type
      : from.nodeId !== to.nodeId || from.handleId !== to.handleId;
  return isAllowed && (!options.isValidConnection || options.isValidConnection(connectionBetween(from, to)));
}
