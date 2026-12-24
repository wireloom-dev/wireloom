import { provideBrowserGlobalErrorListeners, type ApplicationConfig } from '@angular/core';
import { EDGE_LAYER, type EdgeLayer } from '@wireloom/core';
import { pageOptions } from '../shared/page';
import { CanvasLines } from './canvas-lines';

/** The options in the address of this page. */
export const options = pageOptions(location.search);

/**
 * The edge layers the scenarios can run with, by the name in the address (`?edges=canvas`). The packages with a
 * renderer add theirs here. `svg` is the default of the library and needs no provider.
 */
const edgeLayers: Record<string, (() => EdgeLayer) | undefined> = {
  canvas: () => new CanvasLines(),
};

const layer = edgeLayers[options.edges];
if (!layer && options.edges !== 'svg') throw new Error(`There is no edge layer "${options.edges}".`);

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), ...(layer ? [{ provide: EDGE_LAYER, useFactory: layer }] : [])],
};
