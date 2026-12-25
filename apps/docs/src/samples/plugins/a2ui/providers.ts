import { provideMarkdownRenderer, provideA2UI } from '@a2ui/angular';
import { renderMarkdown } from '@a2ui/markdown-it';
import type { ApplicationConfig } from '@angular/core';
import { flowCatalog } from '@wireloom/plugins/a2ui';
import { TaskNode } from './task-node';

export const catalog = flowCatalog({
  id: 'https://example.com/catalogs/plans/v1',
  nodeTypes: { task: TaskNode },
  limits: { nodes: 200 },
  instructions: 'The data of a task has "due", a date such as 2027-01-31.',
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideA2UI({
      catalogs: [catalog],
      actionHandler: (action) => {
        console.log('Send this to the agent:', action.name, action.context);
      },
    }),
    provideMarkdownRenderer(renderMarkdown),
  ],
};
