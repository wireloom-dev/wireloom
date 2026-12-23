import { bootstrapApplication } from '@angular/platform-browser';
import { App, appConfig } from './app';
import { provideCanvasEdgeLayer } from './layers/canvas';
import { provideWebGlEdgeLayer } from './layers/webgl';

// Switching the backend is this one provider.
const layer = { canvas: provideCanvasEdgeLayer(), webgl: provideWebGlEdgeLayer() }[
  new URLSearchParams(location.search).get('layer') ?? ''
];

bootstrapApplication(App, appConfig(layer ?? [])).catch((error: unknown) => console.error(error));
