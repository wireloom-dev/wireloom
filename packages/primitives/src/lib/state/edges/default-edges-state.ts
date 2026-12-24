import { signal } from '@angular/core';
import type { Edge, EdgeEndpoints, MarkerProps, NodeConnection } from '@wireloom/kernel';
import { EdgesState } from '../../contracts';
import type { ArrayBinding, Unregister } from '../../types';
import { noop } from '../../utils/noop';
import { notImplemented } from '../../utils/not-implemented';

/** Stub of WP-102: a flow without edges. */
export class DefaultEdgesState extends EdgesState {
  override readonly ids = signal<readonly string[]>([]).asReadonly();
  override readonly selectedIds = signal<readonly string[]>([]).asReadonly();
  override readonly markers = signal<readonly MarkerProps[]>([]).asReadonly();
  override readonly arrayConnected = signal(false).asReadonly();
  override readonly geometryEpoch = signal(0).asReadonly();

  override edge(): Edge | undefined {
    return undefined;
  }
  override endpoints(): EdgeEndpoints | undefined {
    return undefined;
  }
  override zIndex(): number {
    return 0;
  }
  override connections(): readonly NodeConnection[] {
    return [];
  }
  override list(): readonly Edge[] {
    return [];
  }
  override setEdges(): void {
    notImplemented('WP-102');
  }
  override addEdges(): void {
    notImplemented('WP-102');
  }
  override updateEdge(): void {
    notImplemented('WP-102');
  }
  override updateEdgeData(): void {
    notImplemented('WP-102');
  }
  override apply(): void {
    notImplemented('WP-102');
  }
  override draft(): Unregister {
    return notImplemented('WP-102');
  }
  override takeChangedIds(): readonly string[] {
    return [];
  }
  override connectArray(): ArrayBinding {
    return { sync: noop, destroy: noop };
  }
  override attach(): Unregister {
    return noop;
  }
}
