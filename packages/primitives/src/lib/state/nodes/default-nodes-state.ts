import { signal } from '@angular/core';
import type { Dimensions, InternalNode, Node, NodeGeometry, NodeHandleBounds, Rect } from '@wireloom/kernel';
import { NodesState } from '../../contracts';
import type { ArrayBinding, Unregister } from '../../types';
import { noop } from '../../utils/noop';
import { notImplemented } from '../../utils/not-implemented';

/** Stub of WP-101: a flow without nodes. */
export class DefaultNodesState extends NodesState {
  override readonly ids = signal<readonly string[]>([]).asReadonly();
  override readonly selectedIds = signal<readonly string[]>([]).asReadonly();
  override readonly hiddenIds = signal<readonly string[]>([]).asReadonly();
  override readonly nodesInitialized = signal(false).asReadonly();
  override readonly arrayConnected = signal(false).asReadonly();
  override readonly geometryEpoch = signal(0).asReadonly();

  override node(): Node | undefined {
    return undefined;
  }
  override geometry(): NodeGeometry | undefined {
    return undefined;
  }
  override handles(): NodeHandleBounds | undefined {
    return undefined;
  }
  override measured(): Dimensions | undefined {
    return undefined;
  }
  override children(): readonly string[] {
    return [];
  }
  override internalNode(): InternalNode | undefined {
    return undefined;
  }
  override list(): readonly Node[] {
    return [];
  }
  override lookup(): ReadonlyMap<string, InternalNode> {
    return new Map();
  }
  override setNodes(): void {
    notImplemented('WP-101');
  }
  override addNodes(): void {
    notImplemented('WP-101');
  }
  override updateNode(): void {
    notImplemented('WP-101');
  }
  override updateNodeData(): void {
    notImplemented('WP-101');
  }
  override changeParent(): void {
    notImplemented('WP-101');
  }
  override getNodesBounds(): Rect {
    return notImplemented('WP-101');
  }
  override apply(): void {
    notImplemented('WP-101');
  }
  override setMeasurements(): void {
    notImplemented('WP-101');
  }
  override draft(): Unregister {
    return notImplemented('WP-101');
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
