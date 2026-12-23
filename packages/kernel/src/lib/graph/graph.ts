/*
 * The graph helpers of xyflow, under the same names and with the same results. Ported from xyflow
 * packages/system/src/utils/graph.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import {
  boxToRect,
  getBoundsOfBoxesInto,
  getOverlappingArea,
  nodeToBox,
  nodeToRectInto,
  rectToRendererRect,
} from '../geometry/index.js';
import { indexChildren } from './hierarchy.js';
import type { Box, Edge, EdgeBase, InternalNode, Node, NodeBase, NodeOrigin, Rect, Transform } from '../model/index.js';

const isElement = (value: unknown): value is object => typeof value === 'object' && value !== null && 'id' in value;
const hasEnd = (value: object): boolean => 'source' in value || 'target' in value;

/** Whether a value is usable as a node: it has an id and a position, and no source or target. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- upstream's signature: the caller names the type
export function isNodeBase<NodeType extends NodeBase = Node>(value: unknown): value is NodeType {
  return isElement(value) && 'position' in value && !hasEnd(value);
}

/** Whether a value is usable as an edge: it has an id, a source and a target. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- upstream's signature: the caller names the type
export function isEdgeBase<EdgeType extends EdgeBase = Edge>(value: unknown): value is EdgeType {
  return isElement(value) && 'source' in value && 'target' in value;
}

/** Whether a value is an internal node: it has an id and `internals`, and no source or target. */
export function isInternalNodeBase(value: unknown): value is InternalNode {
  return isElement(value) && 'internals' in value && !hasEnd(value);
}

/** Whether a value is usable as a node. The same as {@link isNodeBase}. */
export const isNode = isNodeBase;

/** Whether a value is usable as an edge. The same as {@link isEdgeBase}. */
export const isEdge = isEdgeBase;

/**
 * The nodes with an edge into a node.
 *
 * @param node - the node, or an object with its id
 * @param nodes - all nodes
 * @param edges - all edges
 */
export function getIncomers<NodeType extends NodeBase>(
  node: NodeType | { id: string },
  nodes: readonly NodeType[],
  edges: readonly EdgeBase[],
): NodeType[] {
  if (!node.id) return [];
  const ids = new Set(edges.filter((edge) => edge.target === node.id).map((edge) => edge.source));
  return nodes.filter((other) => ids.has(other.id));
}

/**
 * The nodes a node has an edge to.
 *
 * @param node - the node, or an object with its id
 * @param nodes - all nodes
 * @param edges - all edges
 */
export function getOutgoers<NodeType extends NodeBase>(
  node: NodeType | { id: string },
  nodes: readonly NodeType[],
  edges: readonly EdgeBase[],
): NodeType[] {
  if (!node.id) return [];
  const ids = new Set(edges.filter((edge) => edge.source === node.id).map((edge) => edge.target));
  return nodes.filter((other) => ids.has(other.id));
}

/**
 * The edges that start or end at any of the nodes.
 *
 * @param nodes - the nodes
 * @param edges - all edges
 */
export function getConnectedEdges<EdgeType extends EdgeBase>(
  nodes: readonly NodeBase[],
  edges: readonly EdgeType[],
): EdgeType[] {
  const ids = new Set(nodes.map((node) => node.id));
  return edges.filter((edge) => ids.has(edge.source) || ids.has(edge.target));
}

/** The rectangle around nodes, or a zero rectangle when there are none. */
function boundsOf(nodes: Iterable<NodeBase | InternalNode<NodeBase>>, nodeOrigin?: Readonly<NodeOrigin>): Rect {
  let bounds: Box | undefined;
  for (const node of nodes) {
    const box = nodeToBox(node, nodeOrigin);
    bounds = bounds ? getBoundsOfBoxesInto(bounds, bounds, box) : box;
  }
  return bounds ? boxToRect(bounds) : { x: 0, y: 0, width: 0, height: 0 };
}

/**
 * The rectangle around nodes. An id or a node that is not in the lookup is skipped.
 *
 * @param nodes - nodes, internal nodes or ids
 * @param params.nodeOrigin - the origin of a node that has none of its own, `[0, 0]` by default
 * @param params.nodeLookup - all nodes by id; needed for ids and for the absolute position of children
 * @returns the bounds, or a zero rectangle when there is no node
 */
export function getNodesBounds<NodeType extends NodeBase>(
  nodes: readonly (NodeType | InternalNode<NodeType> | string)[],
  params: {
    nodeOrigin?: Readonly<NodeOrigin> | undefined;
    nodeLookup?: ReadonlyMap<string, InternalNode<NodeType>> | undefined;
  } = {},
): Rect {
  const { nodeLookup, nodeOrigin } = params;
  const known = nodes.flatMap((node) => {
    if (typeof node !== 'string' && (!nodeLookup || isInternalNodeBase(node))) return [node];
    return nodeLookup?.get(typeof node === 'string' ? node : node.id) ?? [];
  });
  // The compiler cannot see that an internal node of any node type has the fields of the base type.
  return boundsOf(known as (NodeBase | InternalNode<NodeBase>)[], nodeOrigin);
}

/**
 * The rectangle around the internal nodes of a lookup.
 *
 * @param lookup - the nodes by id
 * @param params.filter - which nodes count, every node by default
 * @returns the bounds, or a zero rectangle when there is no node
 */
export function getInternalNodesBounds<Internal extends InternalNode<NodeBase>>(
  lookup: ReadonlyMap<string, Internal>,
  params: { filter?: ((node: Internal) => boolean) | undefined } = {},
): Rect {
  const nodes = [...lookup.values()];
  return boundsOf(params.filter ? nodes.filter(params.filter) : nodes);
}

/**
 * The nodes inside a rectangle. Hidden nodes never are; nodes that are being dragged or whose handles
 * have not been measured always are.
 *
 * @param nodes - the nodes by id
 * @param rect - the rectangle on the screen, relative to the flow container
 * @param transform - the transform of the viewport, `[0, 0, 1]` by default
 * @param partially - whether a node that only overlaps the rectangle counts, `false` by default
 * @param excludeNonSelectableNodes - whether to leave out nodes with `selectable: false`, `false` by default
 */
export function getNodesInside<Internal extends InternalNode<NodeBase>>(
  nodes: ReadonlyMap<string, Internal>,
  rect: Readonly<Rect>,
  transform: Readonly<Transform> = [0, 0, 1],
  partially = false,
  excludeNonSelectableNodes = false,
): Internal[] {
  const area = rectToRendererRect(rect, transform);
  // One rectangle for every node: this runs over all nodes while a selection is drawn.
  const nodeRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  const inside: Internal[] = [];
  for (const node of nodes.values()) {
    if (node.hidden || (excludeNonSelectableNodes && node.selectable === false)) continue;
    const overlap = getOverlappingArea(area, nodeToRectInto(nodeRect, node));
    if (
      !node.internals.handleBounds ||
      node.dragging ||
      (partially && overlap > 0) ||
      overlap >= nodeRect.width * nodeRect.height
    ) {
      inside.push(node);
    }
  }
  return inside;
}

/**
 * What deleting elements removes: the nodes with their descendants, and the edges with every edge
 * attached to a removed node. An element with `deletable: false` stays, and so do the descendants of
 * such a node unless they are named themselves.
 *
 * These are candidates. Upstream also asks `onBeforeDelete` here; the runtime does that with its guards.
 *
 * @param input.nodesToRemove - the nodes to delete, or objects with their ids
 * @param input.edgesToRemove - the edges to delete, or objects with their ids
 * @param input.nodes - all nodes
 * @param input.edges - all edges
 */
export function getElementsToRemove<NodeType extends NodeBase, EdgeType extends EdgeBase>(input: {
  nodesToRemove?: readonly { id: string }[] | undefined;
  edgesToRemove?: readonly { id: string }[] | undefined;
  nodes: readonly NodeType[];
  edges: readonly EdgeType[];
}): { nodes: NodeType[]; edges: EdgeType[] } {
  const { nodesToRemove = [], edgesToRemove = [] } = input;
  const nodes = input.nodes.filter((node) => node.deletable !== false);
  const edges = input.edges.filter((edge) => edge.deletable !== false);

  const requested = new Set(nodesToRemove.map((node) => node.id));
  const children = indexChildren(nodes);
  const removed = new Set(nodes.filter((node) => requested.has(node.id)).map((node) => node.id));
  // A set yields what is added to it during the loop.
  for (const id of removed) {
    for (const childId of children.get(id) ?? []) removed.add(childId);
  }

  const edgeIds = new Set(edgesToRemove.map((edge) => edge.id));
  const isAttached = (edge: EdgeType): boolean => removed.has(edge.source) || removed.has(edge.target);
  return {
    nodes: nodes.filter((node) => removed.has(node.id)),
    // Attached edges come first, as upstream.
    edges: [...edges.filter(isAttached), ...edges.filter((edge) => !isAttached(edge) && edgeIds.has(edge.id))],
  };
}
