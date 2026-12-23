// The application the two Playwright layers run against: server-rendered toy pages, and the
// hand-written flow page on the client (the upstream suite acts as soon as an edge is visible,
// which on a server-rendered page is before anything listens).
import {
  Component,
  mergeApplicationConfig,
  provideBrowserGlobalErrorListeners,
  type ApplicationConfig,
} from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import { provideRouter, RouterOutlet, withComponentInputBinding, type Routes } from '@angular/router';
import { provideServerRendering, RenderMode, withRoutes } from '@angular/ssr';
import { FlowPage } from '../parity/flow-page';
import { PanBox } from '../toy/pan-box';

@Component({
  selector: 'app-toy-page',
  imports: [PanBox],
  template: `<app-pan-box item="node" />`,
})
class ToyPage {}

/** The negative case of the hydration helper: its DOM is rebuilt on the client. */
@Component({
  selector: 'app-recreated',
  template: `<p>rebuilt</p>`,
  host: { ngSkipHydration: 'true' },
})
class Recreated {}

@Component({
  selector: 'app-recreated-page',
  imports: [Recreated],
  template: `<app-recreated />`,
})
class RecreatedPage {}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class App {}

const routes: Routes = [
  { path: 'toy', component: ToyPage },
  { path: 'toy-recreated', component: RecreatedPage },
  { path: 'tests/generic/pane/:config', component: FlowPage },
];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideClientHydration(),
    provideRouter(routes, withComponentInputBinding()),
  ],
};

export const serverConfig = mergeApplicationConfig(appConfig, {
  providers: [
    provideServerRendering(
      withRoutes([
        { path: 'tests/generic/pane/:config', renderMode: RenderMode.Client },
        { path: '**', renderMode: RenderMode.Server },
      ]),
    ),
  ],
});
