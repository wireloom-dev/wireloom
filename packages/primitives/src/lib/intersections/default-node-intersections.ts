import type { Node } from '@wireloom/kernel';
import { NodeIntersections } from '../contracts';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-160. */
export class DefaultNodeIntersections extends NodeIntersections {
  override getIntersectingNodes(): Node[] {
    return notImplemented('WP-160');
  }
  override isNodeIntersecting(): boolean {
    return notImplemented('WP-160');
  }
}
