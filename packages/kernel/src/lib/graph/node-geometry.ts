/*
 * The absolute position, size and z of one node, derived from the node and the geometry of its parent.
 * The rules are those of xyflow packages/system/src/utils/store.ts (`getPositionAbsolute`, `calculateZ`,
 * `calculateChildXYZ`) at 510a0c407862637b4ee4e8c43ef17174e770fce0, without the shared lookup.
 */
import {
  clampPositionInto,
  getNodeDimensions,
  getNodePositionWithOrigin,
  isCoordinateExtent,
  isNumeric,
} from '../geometry/index.js';
import {
  defaults,
  type CoordinateExtent,
  type NodeBase,
  type NodeGeometry,
  type NodeOrigin,
  type ZIndexMode,
} from '../model/index.js';

/** What the geometry of a node depends on besides the node and its parent. */
export type NodeGeometryOptions = Readonly<{
  /** The origin of a node that has none of its own. */
  nodeOrigin: NodeOrigin;
  /** The area every node must stay in. */
  nodeExtent: CoordinateExtent;
  /** Whether a selected node is raised by 1000. It has no effect in `manual` mode. */
  elevateNodesOnSelect: boolean;
  /** `auto` also steps root parents apart. */
  zIndexMode: ZIndexMode;
  /** The value of `indexRootParents` for this node. Only read in `auto` mode, for a node without `parentId`. */
  rootParentIndex?: number | undefined;
  /** Whether another node names this one as its parent, `false` by default. */
  isParent?: boolean | undefined;
  /** The geometry this node had before. It is returned again when nothing changed. */
  previous?: NodeGeometry | undefined;
}>;

/**
 * The derived facts of one node. It reads the node and the geometry of its parent, and no other node.
 *
 * @param node - the node; it is not changed, also when an extent moves its absolute position
 * @param parent - the geometry of the parent; `undefined` for a root and for a node whose parent is
 *   missing, which is then placed like a root
 * @param options - the options of the flow and the facts about this node that need the node list
 * @returns a new value, or `options.previous` when every derived fact is the same
 * @example
 * ```ts
 * const group = resolveNodeGeometry(groupNode, undefined, options);
 * const child = resolveNodeGeometry(childNode, group, { ...options, previous: child });
 * ```
 */
export function resolveNodeGeometry(
  node: NodeBase,
  parent: NodeGeometry | undefined,
  options: NodeGeometryOptions,
): NodeGeometry {
  const { nodeExtent, zIndexMode, isParent = false, previous } = options;
  const dimensions = getNodeDimensions(node);
  const position = getNodePositionWithOrigin(node, options.nodeOrigin);

  if (parent) {
    const { bounds, positionAbsolute } = parent;
    // The extent of a child is relative to its parent, so it applies before the offset.
    if (isCoordinateExtent(node.extent)) clampPositionInto(position, position, node.extent, dimensions);
    position.x += positionAbsolute.x;
    position.y += positionAbsolute.y;
    clampPositionInto(position, position, nodeExtent, dimensions);
    if (node.extent === 'parent') {
      const inside: CoordinateExtent = [
        [bounds.x, bounds.y],
        [bounds.x2, bounds.y2],
      ];
      clampPositionInto(position, position, inside, dimensions);
    }
  } else {
    clampPositionInto(position, position, isCoordinateExtent(node.extent) ? node.extent : nodeExtent, dimensions);
  }

  const rootParentIndex = zIndexMode === 'auto' && !node.parentId ? options.rootParentIndex : undefined;
  let z = isNumeric(node.zIndex) ? node.zIndex : 0;
  if (node.selected && options.elevateNodesOnSelect && zIndexMode !== 'manual') z += defaults.selectedNodeZ;
  if (rootParentIndex !== undefined) z += rootParentIndex * defaults.rootParentZIncrement;
  if (parent && parent.z >= z) z = parent.z + 1;

  const { x, y } = position;
  const { width, height } = dimensions;
  if (
    previous &&
    // Object.is, so that a broken node with a NaN position does not count as changed for ever.
    Object.is(previous.positionAbsolute.x, x) &&
    Object.is(previous.positionAbsolute.y, y) &&
    Object.is(previous.dimensions.width, width) &&
    Object.is(previous.dimensions.height, height) &&
    Object.is(previous.z, z) &&
    previous.isParent === isParent &&
    previous.parentId === node.parentId &&
    previous.rootParentIndex === rootParentIndex
  ) {
    return previous;
  }
  return {
    positionAbsolute: position,
    dimensions,
    bounds: { x, y, x2: x + width, y2: y + height },
    z,
    isParent,
    parentId: node.parentId,
    rootParentIndex,
  };
}
