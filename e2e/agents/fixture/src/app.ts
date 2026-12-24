// The pages the agents suite needs and the examples application does not have. They are rendered on a server, and
// this is a development build: only that one checks the DOM while it hydrates, and says what is wrong.
import { Component, provideBrowserGlobalErrorListeners, type ApplicationConfig } from '@angular/core';
import { provideExperimentalWebMcpForms } from '@angular/forms/signals';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { RouterLink, RouterOutlet, provideRouter } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  template: `
    <a routerLink="/empty">Leave</a>
    <router-outlet />
  `,
})
export class App {}

@Component({ selector: 'app-empty', template: '<p>No flow here.</p>' })
class Empty {}

export const config: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideClientHydration(withEventReplay()),
    provideExperimentalWebMcpForms(),
    provideRouter([
      { path: 'editor', loadComponent: () => import('./editor') },
      { path: 'neighbours', loadComponent: () => import('./neighbours') },
      { path: 'exposed', loadComponent: () => import('./exposed') },
      { path: 'empty', component: Empty },
    ]),
  ],
};
