import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { RenderMode, provideServerRendering, withRoutes } from '@angular/ssr';
import { App, config } from './app';

const server = mergeApplicationConfig(config, {
  providers: [
    provideServerRendering(
      withRoutes([
        // It reads the address before it is rendered.
        { path: 'exposed', renderMode: RenderMode.Client },
        { path: '**', renderMode: RenderMode.Server },
      ]),
    ),
  ],
});

export default (context: BootstrapContext) => bootstrapApplication(App, server, context);
