import type { Signal } from '@angular/core';
import type { EdgeContext } from '../types';
import { notImplemented } from '../utils/not-implemented';

/**
 * The context of an edge. Each property is made when it is first read.
 *
 * @param id - the edge
 */
export function createEdgeContext(id: Signal<string>): EdgeContext {
  return notImplemented('WP-120', id);
}
