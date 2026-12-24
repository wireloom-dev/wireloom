import { inject, signal } from '@angular/core';
import type { SelectionRect } from '@wireloom/kernel';
import { EdgesState, NodesState, SelectionState } from '../contracts';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-140: the selection of the data, read only. */
export class DefaultSelectionState extends SelectionState {
  override readonly nodeIds = inject(NodesState).selectedIds;
  override readonly edgeIds = inject(EdgesState).selectedIds;
  override readonly rect = signal<SelectionRect | null>(null).asReadonly();
  override readonly boxActive = signal(false).asReadonly();

  override select(): void {
    notImplemented('WP-140');
  }
  override deselect(): void {
    notImplemented('WP-140');
  }
  override replace(): void {
    notImplemented('WP-140');
  }
  override selectAll(): void {
    notImplemented('WP-140');
  }
  override clear(): void {
    notImplemented('WP-140');
  }
  override setRect(): void {
    notImplemented('WP-140');
  }
  override setBoxActive(): void {
    notImplemented('WP-140');
  }
}
