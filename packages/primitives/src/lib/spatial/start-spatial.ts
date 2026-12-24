import { DestroyRef, inject } from '@angular/core';
import { SpatialService } from '../contracts';
import { DefaultSpatialService } from './default-spatial-service';

/** Runs when a flow starts. Under a provider the next flow finds no index of this one. */
export function startSpatial(): void {
  const spatial = inject(SpatialService);
  inject(DestroyRef).onDestroy(() => {
    if (spatial instanceof DefaultSpatialService) spatial.reset();
  });
}
