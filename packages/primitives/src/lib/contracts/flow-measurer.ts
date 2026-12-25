import type { Rect } from '@wireloom/kernel';
import type { Unregister } from '../types';

/**
 * Sizes from the browser: the container, the nodes and their handles.
 *
 * - **Invariant.** Everything that is due is read together, then written together as one
 *   transaction. Handle positions are relative to the node and do not depend on the zoom.
 * - **Updates.** An element that is new is measured in the tick that made it, before it is painted. When the browser
 *   reports a new size and when asked with `request`, it is in the next frame. The results are in `NodesState` and
 *   `ViewportState`.
 * - **Server.** Never measures. The sizes of the data are used.
 */
export abstract class FlowMeasurer {
  /**
   * Follows the size of a node.
   *
   * @param id - the node
   * @param element - its element
   */
  abstract observeNode(id: string, element: HTMLElement): Unregister;

  /**
   * Follows the size of the container. For `wlFlow` only.
   *
   * @param element - the element of the flow
   */
  abstract observeContainer(element: HTMLElement): Unregister;

  /**
   * Measures nodes and their handles again in the next frame.
   *
   * @param ids - the nodes, all by default
   */
  abstract request(ids?: readonly string[]): void;

  /** Measures now what is due, for a caller that cannot wait for the frame. */
  abstract flush(): void;

  /** Where the container is in the browser window, or `null` when there is none. Reads layout. */
  abstract containerRect(): Rect | null;
}
