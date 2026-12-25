import type { Routes } from '@angular/router';
// The registry that `pnpm examples:generate` writes from the directories of the examples.
import { routes as exampleRoutes } from '../../../examples/src/app/app.routes';
import type { Culled } from './pages/culled';
import { Start } from './pages/start';

const viewport = { x: -500, y: -200, zoom: 1 };

/** The flows that are larger than their container, each at `culled-<name>`. */
const culled: Record<string, Culled> = {
  sized: { sized: true },
  measured: {},
  viewport: { sized: true, viewport },
  'measured-viewport': { viewport },
  bound: { sized: true, bound: viewport },
  fit: { sized: true, fitView: true },
  'measured-fit': { fitView: true },
  custom: { sized: true, custom: true },
  parts: { sized: true, parts: true },
};

/** The pages of the suite in e2e/ssr. */
const pages: Routes = [
  { path: '', pathMatch: 'full', component: Start },
  { path: 'sized', loadComponent: () => import('./pages/sized').then((m) => m.Sized) },
  { path: 'measured', loadComponent: () => import('./pages/measured').then((m) => m.Measured) },
  {
    path: 'measured-toolbar',
    loadComponent: () => import('./pages/measured-toolbar').then((m) => m.MeasuredToolbar),
  },
  { path: 'plain-portal', loadComponent: () => import('./pages/plain-portal').then((m) => m.PlainPortal) },
  { path: 'custom', loadComponent: () => import('./pages/custom').then((m) => m.Custom) },
  { path: 'portals', loadComponent: () => import('./pages/portals').then((m) => m.Portals) },
  { path: 'components', loadComponent: () => import('./pages/components').then((m) => m.Components) },
  { path: 'headless', loadComponent: () => import('./pages/headless').then((m) => m.Headless) },
  {
    path: 'headless-components',
    loadComponent: () => import('./pages/headless-components').then((m) => m.HeadlessComponents),
  },
  {
    path: 'headless-measured',
    loadComponent: () => import('./pages/headless-measured').then((m) => m.HeadlessMeasured),
  },
  { path: 'two-flows', loadComponent: () => import('./pages/two-flows').then((m) => m.TwoFlows) },
  { path: 'deferred', loadComponent: () => import('./pages/deferred').then((m) => m.Deferred) },
  { path: 'deferred-flows', loadComponent: () => import('./pages/deferred-flows').then((m) => m.DeferredFlows) },
  { path: 'deferred-parts', loadComponent: () => import('./pages/deferred-parts').then((m) => m.DeferredParts) },
  {
    path: 'deferred-headless-parts',
    loadComponent: () => import('./pages/deferred-headless-parts').then((m) => m.DeferredHeadlessParts),
  },
  { path: 'deferred-portal', loadComponent: () => import('./pages/deferred-portal').then((m) => m.DeferredPortal) },
  ...Object.entries(culled).flatMap(([name, data]) => [
    { path: `culled-${name}`, data, loadComponent: () => import('./pages/culled').then((m) => m.CulledPage) },
    { path: `provided-${name}`, data, loadComponent: () => import('./pages/culled').then((m) => m.ProvidedPage) },
  ]),
  ...['headless', 'declared'].map((name) => ({
    path: `culled-${name}`,
    data: { declared: name === 'declared' },
    loadComponent: () => import('./pages/culled-headless').then((m) => m.CulledHeadless),
  })),
  { path: 'large', loadComponent: () => import('./pages/large').then((m) => m.Large) },
];

/**
 * Each page is rendered for every request at its own address, and once in the build below `/static`. The
 * pages of the examples application are here too, at the addresses they have there.
 */
export const routes: Routes = [
  ...pages,
  { path: 'static', children: pages },
  // These cannot be prerendered: they depend on the request, or are there to be caught.
  { path: 'request/:name', loadComponent: () => import('./pages/request').then((m) => m.Request) },
  { path: 'guilty/:of', loadComponent: () => import('./pages/guilty').then((m) => m.Guilty) },
  ...exampleRoutes,
];
