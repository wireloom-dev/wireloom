import type { Provider } from '@angular/core';
import type { EdgeLayer } from '../contracts';
import { startDrawing } from './drawn-edges';
import { EDGE_LAYER, type LayerSource } from './layer-source';

/**
 * Has an `EdgeLayer` draw the edges it takes, instead of SVG. For the whole application, for a component, or for an
 * element around a flow; the nearest one wins. The packages with a renderer have a function of their own on top of it.
 *
 * @param create - makes the layer, in an injection context. All flows below share it
 *
 * @example
 * ```ts
 * bootstrapApplication(App, { providers: [provideEdgeLayer(() => new MyLayer())] });
 * ```
 */
export function provideEdgeLayer(create: () => EdgeLayer): Provider {
  return { provide: EDGE_LAYER, useFactory: (): LayerSource => ({ layer: create(), start: startDrawing }) };
}
