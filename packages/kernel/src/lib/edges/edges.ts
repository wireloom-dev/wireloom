/*
 * The edge list helpers, the stacking order of edges and their visibility. Ported from xyflow
 * packages/system/src/utils/edges/general.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { getBoundsOfBoxes, boxToRect, getOverlappingArea, rectToRendererRect } from '../geometry/index.js';
import {
  defaults,
  errorMessages,
  type Connection,
  type Edge,
  type EdgeBase,
  type InternalNode,
  type NodeGeometry,
  type OnError,
  type Transform,
  type ZIndexMode,
} from '../model/index.js';

/** Makes the id of an edge from what it connects. */
export type GetEdgeId = (edge: Connection | EdgeBase) => string;

/** Options of {@link addEdge}. */
export type AddEdgeOptions = {
  /** Makes the id of an edge that comes without one, {@link getEdgeId} by default. */
  getEdgeId?: GetEdgeId;
  /** Receives error 006 (no source or target) and, from {@link reconnectEdge}, 007 (the edge does not exist). */
  onError?: OnError;
};

/** Options of {@link reconnectEdge}. */
export type ReconnectEdgeOptions = AddEdgeOptions & {
  /** Whether the edge gets a new id made from the new connection, `true` by default. */
  shouldReplaceId?: boolean;
};

/** The fields of a node that decide how high its edges are drawn. An internal node has them. */
export type EdgeZIndexNode = Pick<InternalNode, 'parentId' | 'selected'> & {
  readonly internals: Readonly<{ z: number }>;
};

/**
 * The stacking order of an edge: its own `zIndex`, raised above the nodes it has to be seen on.
 * Nodes without a parent do not raise it, so their edges stay behind them.
 *
 * @param params - the two nodes, the edge's `selected` and `zIndex`, and the options of the flow
 */
export function getElevatedEdgeZIndex({
  sourceNode,
  targetNode,
  selected = false,
  zIndex = 0,
  elevateOnSelect = false,
  zIndexMode = defaults.zIndexMode,
}: {
  sourceNode: EdgeZIndexNode;
  targetNode: EdgeZIndexNode;
  selected?: boolean;
  zIndex?: number;
  elevateOnSelect?: boolean;
  zIndexMode?: ZIndexMode;
}): number {
  if (zIndexMode === 'manual') return zIndex;
  const nodeZ = (node: EdgeZIndexNode): number =>
    node.parentId || (elevateOnSelect && node.selected) ? node.internals.z : 0;
  const edgeZ = elevateOnSelect && selected ? zIndex + defaults.selectedEdgeZ : zIndex;
  return edgeZ + Math.max(nodeZ(sourceNode), nodeZ(targetNode));
}

/**
 * Whether an edge may be in the visible area. As upstream it tests the box around the two nodes, not
 * the path, so a path that swings out of that box does not count.
 *
 * @param params - the geometry of the two nodes, the size of the pane and the transform of the viewport
 */
export function isEdgeVisible({
  source,
  target,
  width,
  height,
  transform,
}: {
  source: Pick<NodeGeometry, 'bounds'>;
  target: Pick<NodeGeometry, 'bounds'>;
  width: number;
  height: number;
  transform: Readonly<Transform>;
}): boolean {
  const box = getBoundsOfBoxes(source.bounds, target.bounds);
  // A box without an area would never overlap anything.
  if (box.x === box.x2) box.x2 += 1;
  if (box.y === box.y2) box.y2 += 1;
  return getOverlappingArea(rectToRendererRect({ x: 0, y: 0, width, height }, transform), boxToRect(box)) > 0;
}

/**
 * Edge ids grouped by stacking order, for a renderer that draws one layer per z.
 *
 * @param edges - the edges in the order they are drawn
 * @returns the groups from the lowest to the highest z; within a group the order of the edges is kept
 */
export function groupEdgesByZ(edges: Iterable<Readonly<{ id: string; z: number }>>): { z: number; ids: string[] }[] {
  const groups = new Map<number, string[]>();
  for (const { id, z } of edges) {
    const ids = groups.get(z);
    if (ids) ids.push(id);
    else groups.set(z, [id]);
  }
  return [...groups].map(([z, ids]) => ({ z, ids })).sort((a, b) => a.z - b.z);
}

/**
 * The default id of a new edge: `xy-edge__` and what it connects.
 *
 * @param edge - the connection
 */
export const getEdgeId: GetEdgeId = ({ source, sourceHandle, target, targetHandle }) =>
  `xy-edge__${source}${sourceHandle ?? ''}-${target}${targetHandle ?? ''}`;

/** No handle, `null` and an empty id all mean the first handle. */
const sameHandle = (a: string | null | undefined, b: string | null | undefined): boolean => (a ?? '') === (b ?? '');

/**
 * Adds an edge to a list of edges, or makes one from a connection first.
 *
 * @param edge - the edge or the connection
 * @param edges - the current edges; the list is not changed
 * @param options - how to make an id, and who hears about an error
 * @returns a new list; or `edges` itself when the connection exists already or lacks an end
 * @example
 * ```ts
 * onConnect = (connection: Connection) => this.edges.update((edges) => addEdge(connection, edges));
 * ```
 */
export function addEdge<E extends EdgeBase = Edge>(
  edge: E | Connection,
  edges: E[],
  options: AddEdgeOptions = {},
): E[] {
  if (!edge.source || !edge.target) {
    options.onError?.('006', errorMessages.error006());
    return edges;
  }
  const exists = edges.some(
    (other) =>
      other.source === edge.source &&
      other.target === edge.target &&
      sameHandle(other.sourceHandle, edge.sourceHandle) &&
      sameHandle(other.targetHandle, edge.targetHandle),
  );
  if (exists) return edges;

  const added = 'id' in edge ? { ...edge } : ({ ...edge, id: (options.getEdgeId ?? getEdgeId)(edge) } as unknown as E);
  if (added.sourceHandle === null) delete added.sourceHandle;
  if (added.targetHandle === null) delete added.targetHandle;
  return [...edges, added];
}

/**
 * Connects an existing edge elsewhere. Everything but its ends, and its id unless told otherwise, is kept.
 *
 * @param oldEdge - the edge to reconnect
 * @param connection - what it connects from now on
 * @param edges - the current edges; the list is not changed
 * @param options - whether and how to make a new id, and who hears about an error
 * @returns a new list with the edge at its end; or `edges` itself when the connection lacks an end or the
 * edge is not in the list
 */
export function reconnectEdge<E extends EdgeBase = Edge>(
  oldEdge: E,
  connection: Connection,
  edges: E[],
  options: ReconnectEdgeOptions = {},
): E[] {
  if (!connection.source || !connection.target) {
    options.onError?.('006', errorMessages.error006());
    return edges;
  }
  if (!edges.some((edge) => edge.id === oldEdge.id)) {
    options.onError?.('007', errorMessages.error007(oldEdge.id));
    return edges;
  }
  const { source, target, sourceHandle, targetHandle } = connection;
  const id = (options.shouldReplaceId ?? true) ? (options.getEdgeId ?? getEdgeId)(connection) : oldEdge.id;
  return [
    ...edges.filter((edge) => edge.id !== oldEdge.id),
    { ...oldEdge, id, source, target, sourceHandle, targetHandle },
  ];
}
