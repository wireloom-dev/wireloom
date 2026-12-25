import type { Routes } from '@angular/router';
import { pageExists, pageResolver } from './content';

const page = { canMatch: [pageExists], resolve: { content: pageResolver } };
const documentation = async () => (await import('./page')).PageView;

export const routes: Routes = [
  { path: '', loadComponent: async () => (await import('./home/home')).Home },
  { path: 'examples', loadComponent: async () => (await import('./gallery')).Gallery },
  { path: 'examples/:example', loadComponent: async () => (await import('./example-page')).ExamplePage, ...page },
  { path: 'guides/:slug', loadComponent: documentation, ...page },
  { path: 'reference/:entry', loadComponent: documentation, ...page },
  { path: '404', loadComponent: async () => (await import('./not-found')).NotFound },
  { path: '**', loadComponent: async () => (await import('./not-found')).NotFound },
];
