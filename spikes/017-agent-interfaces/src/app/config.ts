import { provideA2UI, provideMarkdownRenderer } from '@a2ui/angular';
import { renderMarkdown } from '@a2ui/markdown-it';
import { type ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import { actions } from '../a2ui/actions';
import { createCatalog } from '../a2ui/flow-catalog';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideClientHydration(),
    // Without it the basic catalog's `Text` warns on the console.
    provideMarkdownRenderer(renderMarkdown),
    provideA2UI(() => ({ catalogs: [createCatalog()], actionHandler: (action) => actions.listener(action) })),
  ],
};
