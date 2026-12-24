import type { Node, Rect } from '@wireloom/kernel';

/**
 * Which nodes overlap.
 *
 * - **Invariant.** A node does not overlap itself. A node without a size overlaps nothing.
 * - **Updates.** Methods read signals, of the nodes that are asked for.
 * - **Server.** The same as in the browser.
 */
export abstract class NodeIntersections {
  /**
   * The nodes a node or a rectangle overlaps.
   *
   * @param area - a node, or a rectangle in flow coordinates
   * @param partially - whether touching is enough, `true` by default
   * @param nodes - the nodes to look at, all by default
   */
  abstract getIntersectingNodes(
    area: { readonly id: string } | Rect,
    partially?: boolean,
    nodes?: readonly Node[],
  ): Node[];

  /**
   * Whether a node or a rectangle overlaps an area.
   *
   * @param node - a node, or a rectangle in flow coordinates
   * @param area - the area in flow coordinates
   * @param partially - whether touching is enough, `true` by default
   */
  abstract isNodeIntersecting(node: { readonly id: string } | Rect, area: Rect, partially?: boolean): boolean;
}
