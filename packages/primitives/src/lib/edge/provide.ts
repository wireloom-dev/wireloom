import { inject, type Provider } from '@angular/core';
import { edgePaths } from '@wireloom/kernel';
import { EdgeLayer } from '../contracts';
import { EDGE_LAYER, EDGE_PATHS, FLOW_BEHAVIORS } from '../tokens';
import { provideBuiltIn } from '../utils/extensions';
import { startEdgeEvents } from './edge-events';
import { SvgEdgeLayer } from './svg-edge-layer';

/** The layer of a renderer package or SVG, the built-in edge types and the outputs about edges, for the scope of a flow. */
export function provideEdgeLayer(): Provider[] {
  return [
    {
      provide: EdgeLayer,
      useFactory: (): EdgeLayer => inject(EDGE_LAYER, { optional: true }) ?? new SvgEdgeLayer(),
    },
    ...provideBuiltIn(EDGE_PATHS, () => edgePaths),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startEdgeEvents),
  ];
}
