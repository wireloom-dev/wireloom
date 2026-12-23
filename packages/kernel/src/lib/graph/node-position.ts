/*
 * Where a node may go, and the position that puts it there. Ported from xyflow
 * packages/system/src/utils/graph.ts (`calculateNodePosition`) and subflows.ts (`changeParentNode`) at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { clampPosition, getNodeDimensions, isCoordinateExtent } from '../geometry/index.js';
import {
  defaults,
  errorMessages,
  infiniteExtent,
  type CoordinateExtent,
  type InternalNode,
  type NodeBase,
  type NodeOrigin,
  type OnError,
  type XYPosition,
} from '../model/index.js';

type Lookup = ReadonlyMap<string, InternalNode<NodeBase>>;

/**
 * The extent a node may move in, in absolute coordinates.
 *
 * As upstream, `extent: 'parent'` replaces the extent of the flow also when it cannot be applied: when
 * the node expands its parent, and when the parent is missing or has no size.
 *
 * @param node - the node
 * @param lookup - all nodes by id, for the parent
 * @param nodeExtent - the extent of a node that has none of its own
 * @param onError - receives error 005 for a parent extent without a parent
 */
export function getNodeExtent(
  node: InternalNode<NodeBase>,
  lookup: Lookup,
  nodeExtent: CoordinateExtent,
  onError?: OnError,
): CoordinateExtent {
  const { extent } = node;
  const parent = node.parentId ? lookup.get(node.parentId) : undefined;
  if (extent === 'parent') {
    if (node.expandParent) return infiniteExtent;
    if (!parent) {
      onError?.('005', errorMessages.error005());
      return infiniteExtent;
    }
    const { width, height } = getNodeDimensions(parent);
    if (!width || !height) return infiniteExtent;
    const { x, y } = parent.internals.positionAbsolute;
    return [
      [x, y],
      [x + width, y + height],
    ];
  }
  if (!isCoordinateExtent(extent)) return nodeExtent;
  if (!parent) return extent;
  const { x, y } = parent.internals.positionAbsolute;
  return [
    [extent[0][0] + x, extent[0][1] + y],
    [extent[1][0] + x, extent[1][1] + y],
  ];
}

/**
 * The next position of a node, inside its extent.
 *
 * @param input.nodeId - the node; an unknown one is reported as error 012 and its position returned as it is
 * @param input.nextPosition - where the top left corner of the node should go, in absolute coordinates
 * @param input.nodeLookup - all nodes by id
 * @param input.nodeOrigin - the origin of a node that has none of its own, `[0, 0]` by default
 * @param input.nodeExtent - the extent of a node that has none of its own, unbounded by default
 * @param input.onError - receives error 005 for a parent extent without a parent, and 015 for a node
 *   that has not been measured
 * @returns the position to store on the node, relative to its parent and origin, and the absolute one
 */
export function calculateNodePosition(input: {
  nodeId: string;
  nextPosition: Readonly<XYPosition>;
  nodeLookup: Lookup;
  nodeOrigin?: Readonly<NodeOrigin> | undefined;
  nodeExtent?: CoordinateExtent | undefined;
  onError?: OnError | undefined;
}): { position: XYPosition; positionAbsolute: XYPosition } {
  const { nodeId, nextPosition, nodeLookup, nodeOrigin = defaults.nodeOrigin, onError } = input;
  const node = nodeLookup.get(nodeId);
  if (!node) {
    onError?.('012', errorMessages.error012(nodeId));
    return { position: { ...nextPosition }, positionAbsolute: { ...nextPosition } };
  }
  const extent = getNodeExtent(node, nodeLookup, input.nodeExtent ?? infiniteExtent, onError);
  // Only the measured size counts here, not the declared one.
  const { width, height } = node.measured;
  const positionAbsolute = clampPosition(nextPosition, extent, node.measured);
  if (width === undefined || height === undefined) onError?.('015', errorMessages.error015());

  const parent = node.parentId ? nodeLookup.get(node.parentId) : undefined;
  const corner = parent?.internals.positionAbsolute ?? { x: 0, y: 0 };
  const origin = node.origin ?? nodeOrigin;
  return {
    position: {
      x: positionAbsolute.x - corner.x + (width ?? 0) * origin[0],
      y: positionAbsolute.y - corner.y + (height ?? 0) * origin[1],
    },
    positionAbsolute,
  };
}

/**
 * Moves a node to another parent, or out of its parent, and keeps it where it is on screen.
 *
 * As upstream, it does not look for cycles: do not move a node into one of its own descendants (see
 * `getDescendantIds`).
 *
 * @param node - the node
 * @param parentId - the id of the new parent; `null` or `undefined` for none
 * @param lookup - all nodes by id, the node included
 * @param nodeOrigin - the origin of a node that has none of its own, `[0, 0]` by default
 * @returns a copy with the new `parentId` and `position`, or `node` itself when the node or the parent
 *   is unknown or when they are the same
 */
export function changeParent<NodeType extends NodeBase>(
  node: NodeType,
  parentId: string | null | undefined,
  lookup: Lookup,
  nodeOrigin: Readonly<NodeOrigin> = defaults.nodeOrigin,
): NodeType {
  const internal = lookup.get(node.id);
  const parent = typeof parentId === 'string' ? lookup.get(parentId) : undefined;
  if (!internal || parentId === node.id || (typeof parentId === 'string' && !parent)) return node;

  const { positionAbsolute } = internal.internals;
  const { width, height } = getNodeDimensions(internal);
  const origin = internal.origin ?? nodeOrigin;
  const corner = parent?.internals.positionAbsolute ?? { x: 0, y: 0 };
  const position = {
    x: positionAbsolute.x + origin[0] * width - corner.x,
    y: positionAbsolute.y + origin[1] * height - corner.y,
  };
  const moved: NodeType = { ...node, position };
  if (parent) moved.parentId = parent.id;
  else delete moved.parentId;
  return moved;
}
