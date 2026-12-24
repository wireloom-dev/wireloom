import type { Provider } from '@angular/core';
import { SpatialService } from '../contracts';
import { FLOW_BEHAVIORS } from '../tokens';
import { provideBuiltIns } from '../utils/extensions';
import { DefaultSpatialService } from './default-spatial-service';
import { startSpatial } from './start-spatial';

/** The spatial index, for the scope of a flow. */
export function provideSpatial(): Provider[] {
  return [
    { provide: SpatialService, useClass: DefaultSpatialService },
    ...provideBuiltIns(FLOW_BEHAVIORS, startSpatial),
  ];
}
