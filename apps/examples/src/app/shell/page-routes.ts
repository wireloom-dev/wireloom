import type { Routes } from '@angular/router';
import { Overview } from './overview';
import { PAGES, titleOf, type Pages } from './pages';
import { Shell } from './shell';

/** The routes of the registry. Examples get the header; a test page has the window to itself, as upstream. */
export function pageRoutes(pages: Pages): Routes {
  return [
    { path: '', pathMatch: 'full', redirectTo: 'examples' },
    {
      path: 'examples',
      component: Shell,
      providers: [{ provide: PAGES, useValue: pages }],
      children: [
        { path: '', component: Overview, title: 'Wireloom examples' },
        ...pages.examples.map(({ name, load }) => ({
          path: name,
          loadComponent: load,
          title: `${titleOf(name)} - Wireloom examples`,
        })),
      ],
    },
    ...pages.tests.map(({ group, name, load }) => ({
      path: `tests/generic/${group}/${name}`,
      loadComponent: load,
      title: `${group}/${name} - Wireloom tests`,
    })),
  ];
}
