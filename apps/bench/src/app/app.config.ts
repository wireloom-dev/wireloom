import { provideBrowserGlobalErrorListeners, type ApplicationConfig, type Provider } from '@angular/core';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';
import { pageOptions } from '../shared/page';

/** The options in the address of this page. */
export const options = pageOptions(location.search);

/**
 * The edge layers the scenarios can run with, by the name in the address (`?edges=canvas`). The packages with a
 * renderer add theirs here. `svg` is the default of the library and needs no provider.
 */
const edgeLayers: Record<string, (() => Provider[]) | undefined> = {
  canvas: () => provideCanvasEdgeLayer(),
};

const layer = edgeLayers[options.edges];
if (!layer && options.edges !== 'svg') throw new Error(`There is no edge layer "${options.edges}".`);

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), layer?.() ?? []],
};
