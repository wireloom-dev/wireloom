import type { Routes } from '@angular/router';
import { pageResolver } from './content';
import { PageView } from './page';

export const routes: Routes = ['', 'guides/:slug', 'reference/:entry', '**'].map((path) => ({
  path,
  component: PageView,
  resolve: { content: pageResolver },
}));
