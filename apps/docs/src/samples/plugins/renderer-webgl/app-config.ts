import type { ApplicationConfig } from '@angular/core';
import { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';

export const appConfig: ApplicationConfig = {
  providers: [
    // The options are the ones of the canvas.
    provideWebglEdgeLayer({ levelOfDetail: { below: 0.4 }, labelFontSize: 12 }),
  ],
};
