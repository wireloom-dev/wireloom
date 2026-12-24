import type { ApplicationConfig } from '@angular/core';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';

export const appConfig: ApplicationConfig = {
  providers: [
    provideCanvasEdgeLayer({
      // Below this zoom a node is a rectangle.
      levelOfDetail: { below: 0.4 },
      // As in the stylesheet of the application.
      labelFontSize: 12,
      messages: {
        edges: (count) => `${String(count)} Verbindungen`,
        instructions: 'Mit den Pfeiltasten von Verbindung zu Verbindung, mit Escape zurück.',
      },
    }),
  ],
};
