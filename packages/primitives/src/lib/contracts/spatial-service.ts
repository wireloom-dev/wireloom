import type { Signal, WritableSignal } from '@angular/core';
import type { HandleBounds, InternalNode, Rect, SpatialIndex, XYPosition } from '@wireloom/kernel';

/**
 * Answers "what is here?" for nodes, handles and edges.
 *
 * - **Invariant.** The answers are the ones a scan of all nodes would give; an index only makes them
 *   faster. Hidden elements are left out of the answers. In the visible ids a hidden node is left out only with
 *   `onlyRenderVisibleElements`, and a hidden edge never is, as in xyflow: its view renders nothing.
 * - **Updates.** The index catches up with the state on the next question, so an answer is never
 *   old. The signals follow the state and the viewport.
 * - **Server.** The same as in the browser.
 */
export abstract class SpatialService {
  /** The nodes by place, for the sessions of the kernel. Up to date when it is read; only this service writes to it. */
  abstract readonly nodeIndex: SpatialIndex<InternalNode>;
  /** The nodes to render: all, or with `onlyRenderVisibleElements` the ones in view. In rendering order. */
  abstract readonly visibleNodeIds: Signal<readonly string[]>;
  /**
   * Leaves nodes out of {@link visibleNodeIds}, for an extension that shows them without an element. It receives what
   * would be rendered and gives back what is, in the order of the nodes. It may read other signals, and it need not
   * read this one: who does follows every step of the viewport. All of them by default. The other answers of this
   * service are not changed by it.
   */
  abstract readonly nodeFilter: WritableSignal<(ids: Signal<readonly string[]>) => readonly string[]>;
  /** The edges to render: all, or with `onlyRenderVisibleElements` the ones in view. In rendering order. */
  abstract readonly visibleEdgeIds: Signal<readonly string[]>;

  /**
   * The nodes in a rectangle.
   *
   * @param rect - the rectangle in flow coordinates
   * @param partially - whether touching is enough; otherwise a node has to be inside
   */
  abstract nodesIn(rect: Rect, partially?: boolean): readonly string[];
  /**
   * The nodes at a point, the topmost first.
   *
   * @param point - the point in flow coordinates
   */
  abstract nodesAt(point: Readonly<XYPosition>): readonly string[];
  /**
   * The handles near a point, the nearest first. `x` and `y` of a handle are its centre in flow coordinates,
   * as in `getClosestHandle`.
   *
   * @param point - the point in flow coordinates
   * @param radius - the distance in flow coordinates
   */
  abstract handlesNear(point: Readonly<XYPosition>, radius: number): readonly HandleBounds[];
  /**
   * The edges at a point, the topmost first. A canvas or WebGL layer has no elements to hit, so its
   * edges are found here.
   *
   * @param point - the point in flow coordinates
   * @param tolerance - how far from the line, in flow coordinates
   */
  abstract edgesAt(point: Readonly<XYPosition>, tolerance: number): readonly string[];
  /**
   * The edges in a rectangle.
   *
   * @param rect - the rectangle in flow coordinates
   */
  abstract edgesIn(rect: Rect): readonly string[];
}
