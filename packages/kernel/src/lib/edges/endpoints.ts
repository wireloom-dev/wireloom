/*
 * Where an edge starts and ends. Ported from xyflow packages/system/src/utils/edges/positions.ts at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0; a missing handle is part of the result instead of a callback.
 */
import {
  ConnectionMode,
  Position,
  type EdgeBase,
  type EdgeEndpoints,
  type HandleBounds,
  type HandleType,
  type NodeGeometry,
  type NodeHandleBounds,
  type XYPosition,
} from '../model/index.js';

/**
 * The end points of an edge, or `null` and why there are none: with a `code` a handle does not exist,
 * without one a node has not been measured yet.
 */
export type EdgeEndpointsResult =
  | Readonly<{ endpoints: EdgeEndpoints; code?: undefined }>
  | Readonly<{ endpoints: null; code?: undefined }>
  | Readonly<{
      endpoints: null;
      /** The key into `errorMessages`. */
      code: '008';
      /** The end of the edge whose handle is missing; the source when both are. */
      handleType: HandleType;
      /** The id the edge names, `null` when it names none and the node has no handle at that end. */
      handleId: string | null;
    }>;

/** Without an id the first handle is meant. */
const findHandle = (handles: readonly HandleBounds[], id: string | null | undefined): HandleBounds | undefined =>
  id ? handles.find((handle) => handle.id === id) : handles[0];

/**
 * The point of a handle where an edge connects, in flow coordinates: the middle of its outer side.
 *
 * @param node - the node the handle belongs to
 * @param handle - the handle; with `null` the node itself is taken for one
 * @param fallbackPosition - the side to take when there is no handle, the left by default
 * @param center - return the centre of the handle instead
 */
export function getHandlePosition(
  node: Pick<NodeGeometry, 'positionAbsolute' | 'dimensions'>,
  handle: Readonly<HandleBounds> | null,
  fallbackPosition: Position = Position.Left,
  center = false,
): XYPosition {
  const x = (handle?.x ?? 0) + node.positionAbsolute.x;
  const y = (handle?.y ?? 0) + node.positionAbsolute.y;
  const { width, height } = handle ?? node.dimensions;
  if (center) return { x: x + width / 2, y: y + height / 2 };

  switch (handle?.position ?? fallbackPosition) {
    case Position.Top:
      return { x: x + width / 2, y };
    case Position.Right:
      return { x: x + width, y: y + height / 2 };
    case Position.Bottom:
      return { x: x + width / 2, y: y + height };
    case Position.Left:
      return { x, y: y + height / 2 };
  }
}

/**
 * Where an edge starts and ends, computed from its two nodes and their handles alone.
 *
 * @param edge - the edge; without a handle id it connects to the first handle
 * @param source - the geometry of the source node
 * @param target - the geometry of the target node
 * @param handles - the handles of the two nodes, left out while they are neither declared nor measured
 * @param connectionMode - in loose mode the edge may end at a source handle too
 * @returns the end points; or `endpoints: null`, with the error code and the handle when one does not exist
 * @example
 * ```ts
 * const result = resolveEdgeEndpoints(edge, source, target, { source: a, target: b }, ConnectionMode.Strict);
 * if (result.endpoints) draw(getBezierPath(result.endpoints));
 * else if (result.code) report(result.code, result.handleType);
 * ```
 */
export function resolveEdgeEndpoints(
  edge: Pick<EdgeBase, 'sourceHandle' | 'targetHandle'>,
  source: NodeGeometry,
  target: NodeGeometry,
  handles: Readonly<{ source?: Readonly<NodeHandleBounds>; target?: Readonly<NodeHandleBounds> }>,
  connectionMode: ConnectionMode,
): EdgeEndpointsResult {
  // Upstream waits for a width only.
  if (!handles.source || !handles.target || !source.dimensions.width || !target.dimensions.width) {
    return { endpoints: null };
  }

  const sourceHandle = findHandle(handles.source.source ?? [], edge.sourceHandle);
  if (!sourceHandle) return missingHandle('source', edge.sourceHandle);

  const targets = handles.target.target ?? [];
  const targetHandle = findHandle(
    connectionMode === ConnectionMode.Strict ? targets : [...targets, ...(handles.target.source ?? [])],
    edge.targetHandle,
  );
  if (!targetHandle) return missingHandle('target', edge.targetHandle);

  const start = getHandlePosition(source, sourceHandle);
  const end = getHandlePosition(target, targetHandle);
  return {
    endpoints: {
      sourceX: start.x,
      sourceY: start.y,
      targetX: end.x,
      targetY: end.y,
      sourcePosition: sourceHandle.position,
      targetPosition: targetHandle.position,
    },
  };
}

const missingHandle = (handleType: HandleType, handleId: string | null | undefined): EdgeEndpointsResult => ({
  endpoints: null,
  code: '008',
  handleType,
  handleId: handleId ?? null,
});
