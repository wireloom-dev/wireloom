import { toInternalNode, type InternalNode, type Node, type NodeGeometry, type SpatialEntry } from '@wireloom/kernel';
import type { NodesState } from '../contracts';
import { carriedNodes } from '../utils/carried-nodes';

/**
 * The entry of a node, with the meaning of `getNodeEntry` of the kernel. The place is the one at the
 * time it was made. The rest is looked up when it is read: an index of all nodes then costs no
 * `InternalNode` for the ones nobody finds, and a node that is found is never an old one.
 */
class NodeEntry implements SpatialEntry<InternalNode> {
  readonly id: string;
  readonly rect: SpatialEntry<InternalNode>['rect'];

  constructor(
    private readonly nodes: NodesState,
    private readonly node: Node,
    private readonly geometry: NodeGeometry,
  ) {
    this.id = node.id;
    this.rect = { ...geometry.positionAbsolute, ...geometry.dimensions };
  }

  get value(): InternalNode {
    // Somebody who keeps the index while the node goes finds it as it was.
    return this.nodes.internalNode(this.id) ?? toInternalNode(this.node, this.geometry);
  }

  /**
   * Without handles it has to be rendered to be measured, and a dragged node must not vanish under the pointer. Unlike
   * in the kernel, one that the drag only carries along may.
   */
  get always(): boolean {
    const { nodes, id } = this;
    return !nodes.handles(id) || (nodes.node(id)?.dragging === true && !carriedNodes.get(nodes)?.has(id));
  }
}

/**
 * The entry of a node; nothing when there is no such node.
 *
 * @param nodes - the nodes
 * @param id - the node
 */
export function nodeEntry(nodes: NodesState, id: string): SpatialEntry<InternalNode> | undefined {
  const node = nodes.node(id);
  const geometry = nodes.geometry(id);
  return node && geometry && new NodeEntry(nodes, node, geometry);
}
