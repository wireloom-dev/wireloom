/*
 * Finds the measured handle a reference means. Ported from `getHandle` in xyflow
 * packages/system/src/xyhandle/utils.ts and `getHandlePosition` in
 * packages/system/src/utils/edges/positions.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import {
  ConnectionMode,
  type HandleBounds,
  type HandleRef,
  type InternalNode,
  type NodeBase,
  type XYPosition,
} from '../../model/index.js';

/** The centre of a handle in flow coordinates. */
export function centerOf(node: InternalNode<NodeBase>, handle: Readonly<HandleBounds>): XYPosition {
  const { x, y } = node.internals.positionAbsolute;
  return { x: handle.x + x + handle.width / 2, y: handle.y + y + handle.height / 2 };
}

/**
 * The measured handle of a node. Without an id the first one is meant.
 *
 * As upstream, loose mode looks through the source handles and then the target handles, whatever the
 * type asked for: when a node has a source and a target with the same id, the source is found.
 */
export function findHandle(
  node: InternalNode<NodeBase>,
  { handleId, type }: HandleRef,
  connectionMode: ConnectionMode,
): HandleBounds | undefined {
  const bounds = node.internals.handleBounds;
  const handles =
    connectionMode === ConnectionMode.Strict
      ? (bounds?.[type] ?? [])
      : [...(bounds?.source ?? []), ...(bounds?.target ?? [])];
  return handleId ? handles.find((handle) => handle.id === handleId) : handles[0];
}
