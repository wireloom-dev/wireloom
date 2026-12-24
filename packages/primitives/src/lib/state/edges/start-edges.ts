import { DestroyRef, inject } from '@angular/core';
import { EdgesState } from '../../contracts';
import { DefaultEdgesState } from './default-edges-state';

/** Runs when a flow starts. Under a provider the next flow finds no edges of this one. */
export function startEdges(): void {
  const edges = inject(EdgesState);
  inject(DestroyRef).onDestroy(() => {
    if (edges instanceof DefaultEdgesState) edges.reset();
  });
}
