import { inject } from '@angular/core';
import {
  evaluateAbsolutePosition,
  getIntersectingNodes,
  getNodePositionWithOrigin,
  isNode,
  isNodeIntersecting,
  isRectObject,
  nodeToRect,
  type InternalNode,
  type Node,
  type Rect,
  type SpatialEntry,
} from '@wireloom/kernel';
import { FlowOptions, NodeIntersections, NodesState, SpatialService } from '../contracts';

type Target = { readonly id: string } | Rect;

/** For the kernel, when both sides are rectangles and there is nothing to look up. */
const noNodes = new Map<string, SpatialEntry<InternalNode>>();

const hasArea = ({ width, height }: Rect): boolean => width > 0 && height > 0;

/**
 * Asks the index of the `SpatialService`, so a question costs the nodes near the rectangle. A question about
 * nodes that are named asks the state for those.
 */
export class DefaultNodeIntersections extends NodeIntersections {
  private readonly nodes = inject(NodesState);
  private readonly spatial = inject(SpatialService);
  private readonly nodeOrigin = inject(FlowOptions).get('nodeOrigin');

  override getIntersectingNodes(area: Target, partially = true, nodes?: readonly Node[]): Node[] {
    const rect = this.rectOf(area);
    if (!rect) return [];
    const isOther = (id: string): boolean => isRectObject(area) || id !== area.id;
    if (nodes) return nodes.filter((node) => isOther(node.id) && this.isNodeIntersecting(node, rect, partially));
    return getIntersectingNodes(this.spatial.nodeIndex, rect, partially).flatMap((found) => {
      const node = this.nodes.node(found.id);
      return node && isOther(found.id) && hasArea(nodeToRect(found)) ? [node] : [];
    });
  }

  override isNodeIntersecting(node: Target, area: Rect, partially = true): boolean {
    const rect = this.rectOf(node);
    return rect !== undefined && isNodeIntersecting(noNodes, rect, area, partially);
  }

  /** The place of a target in the flow; nothing for a node that is not there or has no size. */
  private rectOf(target: Target): Rect | undefined {
    if (isRectObject(target)) return target;
    const rect = this.placeOf(target);
    return rect && hasArea(rect) ? rect : undefined;
  }

  /**
   * As upstream, a node object counts where it says it is, so an application can ask about a place before it
   * moves the node there.
   */
  private placeOf(target: { readonly id: string }): Rect | undefined {
    const known = this.nodes.node(target.id);
    if (isNode(target) && !(known && isAtSamePlace(known, target))) {
      const { parentId } = target;
      const nodeOrigin = this.nodeOrigin();
      const measured = target.measured ?? this.nodes.measured(target.id);
      const sized = measured ? { ...target, measured } : target;
      const corner = getNodePositionWithOrigin(sized, nodeOrigin);
      const position =
        parentId === undefined
          ? corner
          : evaluateAbsolutePosition(corner, undefined, parentId, this.nodes.lookup(), nodeOrigin);
      return { ...nodeToRect(sized), ...position };
    }
    const geometry = this.nodes.geometry(target.id);
    return geometry && { ...geometry.positionAbsolute, ...geometry.dimensions };
  }
}

const isAtSamePlace = (a: Node, b: Node): boolean =>
  a.position.x === b.position.x && a.position.y === b.position.y && a.parentId === b.parentId;
