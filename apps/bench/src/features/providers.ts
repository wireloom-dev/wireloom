import type { Provider } from '@angular/core';
import { provideWireloom, withSpatialIndex } from '@wireloom/core';
import { packedRTree } from '@wireloom/plugins/spatial-index';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';
import { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';
import { orthogonalRouter, withEdgeRouting } from '@wireloom/routing';
import { PICTURES_BELOW, type Feature } from './names';

/** The features that are switched on by a provider. The others are in the template. */
export function providersOf(feature: Feature): Provider[] {
  switch (feature) {
    case 'canvas-edges':
      return provideCanvasEdgeLayer();
    case 'webgl-edges':
      return provideWebglEdgeLayer();
    case 'level-of-detail':
      return provideCanvasEdgeLayer({ levelOfDetail: { below: PICTURES_BELOW } });
    case 'spatial-index':
      return [provideWireloom(withSpatialIndex(packedRTree))];
    case 'routing':
      return [provideWireloom(withEdgeRouting({ around: orthogonalRouter() }))];
    default:
      return [];
  }
}
