import { inject, type Provider } from '@angular/core';
import { EdgeLayer } from '../contracts';
import { EDGE_LAYER } from '../tokens';
import { SvgEdgeLayer } from './svg-edge-layer';

/** The layer of a renderer package or SVG, and the outputs about edges, for the scope of a flow. */
export function provideEdgeLayer(): Provider[] {
  return [
    {
      provide: EdgeLayer,
      useFactory: (): EdgeLayer => inject(EDGE_LAYER, { optional: true }) ?? new SvgEdgeLayer(),
    },
  ];
}
