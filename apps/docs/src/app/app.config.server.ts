import { mergeApplicationConfig, type ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { CONTENT_SOURCE } from './content';
import { loadContent } from './content.server';

const serverConfig: ApplicationConfig = {
  providers: [provideServerRendering(withRoutes(serverRoutes)), { provide: CONTENT_SOURCE, useValue: loadContent }],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
