import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, RenderMode, withRoutes } from '@angular/ssr';
import { App, appConfig } from './app';
import { provideWebGlEdgeLayer } from './layers/webgl';

// The server has a GPU layer provided too, and must still render SVG.
const config = mergeApplicationConfig(appConfig(provideWebGlEdgeLayer()), {
  providers: [provideServerRendering(withRoutes([{ path: '**', renderMode: RenderMode.Server }]))],
});

export default (context: BootstrapContext) => bootstrapApplication(App, config, context);
