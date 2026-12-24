import { DestroyRef, inject } from '@angular/core';
import { ViewportState } from '../../contracts';
import { DefaultViewportState } from './default-viewport-state';

/** Runs when a flow starts. Under a provider the next flow starts at its own viewport. */
export function startViewport(): void {
  const viewport = inject(ViewportState);
  inject(DestroyRef).onDestroy(() => {
    if (viewport instanceof DefaultViewportState) viewport.reset();
  });
}
