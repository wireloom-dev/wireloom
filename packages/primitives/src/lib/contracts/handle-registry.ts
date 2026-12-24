import type { HandleRef } from '@wireloom/kernel';
import type { HandleDescriptor, Unregister } from '../types';

/**
 * The handles on the screen, with what the application allows them. Where they are is in
 * `NodesState.handles`, also for handles that are not rendered.
 *
 * - **Invariant.** One descriptor per node, type and id. A second one replaces the first and is
 *   reported.
 * - **Updates.** `wlHandle` registers when it is created and again when its id or type changes; the
 *   node is measured again each time. Methods read signals, per node.
 * - **Server.** Handles register there too, so a declared handle can be placed.
 */
export abstract class HandleRegistry {
  /**
   * Adds a handle.
   *
   * @param handle - what the handle is and allows
   */
  abstract register(handle: HandleDescriptor): Unregister;

  /**
   * One handle.
   *
   * @param handle - the node, the type and the id
   */
  abstract handle(handle: HandleRef): HandleDescriptor | undefined;

  /**
   * The handles of a node, in the order they were added.
   *
   * @param nodeId - the node
   */
  abstract handlesOf(nodeId: string): readonly HandleDescriptor[];
}
