import type { InternalNode, NodeBase, NodeGeometry, NodeHandleBounds } from '../model/index.js';

/**
 * Assembles the read-only view of a node that upstream calls an internal node. Make it when somebody
 * asks for it; nothing stores it.
 *
 * @param node - the node of the application
 * @param geometry - its geometry, from `resolveNodeGeometry`
 * @param handleBounds - its measured handles, missing while it has not been measured
 */
export function toInternalNode<NodeType extends NodeBase>(
  node: NodeType,
  geometry: NodeGeometry,
  handleBounds?: NodeHandleBounds,
): InternalNode<NodeType> {
  const { positionAbsolute, z, isParent, rootParentIndex } = geometry;
  return {
    ...node,
    measured: { ...node.measured },
    internals: {
      positionAbsolute,
      z,
      isParent,
      userNode: node,
      ...(rootParentIndex === undefined ? {} : { rootParentIndex }),
      ...(handleBounds ? { handleBounds } : {}),
    },
  };
}
