import type { Provider } from '@angular/core';
import { SpatialService } from '../contracts';
import { DefaultSpatialService } from './default-spatial-service';

/** The spatial index, for the scope of a flow. */
export function provideSpatial(): Provider[] {
  return [{ provide: SpatialService, useClass: DefaultSpatialService }];
}
