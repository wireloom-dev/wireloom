import type { Signal } from '@angular/core';
import type { NodeContext } from '../types';
import { notImplemented } from '../utils/not-implemented';

/**
 * The context of a node. Each property is made when it is first read, so a node that uses two of
 * them pays for two.
 *
 * @param id - the node
 */
export function createNodeContext(id: Signal<string>): NodeContext {
  return notImplemented('WP-110', id);
}
