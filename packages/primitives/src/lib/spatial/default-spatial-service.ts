import { inject } from '@angular/core';
import type { HandleBounds, InternalNode, SpatialIndex } from '@wireloom/kernel';
import { EdgesState, NodesState, SpatialService } from '../contracts';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-106: everything is visible. */
export class DefaultSpatialService extends SpatialService {
  override readonly visibleNodeIds = inject(NodesState).ids;
  override readonly visibleEdgeIds = inject(EdgesState).ids;

  override get nodeIndex(): SpatialIndex<InternalNode> {
    return notImplemented('WP-106');
  }
  override nodesIn(): readonly string[] {
    return notImplemented('WP-106');
  }
  override nodesAt(): readonly string[] {
    return notImplemented('WP-106');
  }
  override handlesNear(): readonly HandleBounds[] {
    return notImplemented('WP-106');
  }
  override edgesAt(): readonly string[] {
    return notImplemented('WP-106');
  }
  override edgesIn(): readonly string[] {
    return notImplemented('WP-106');
  }
}
