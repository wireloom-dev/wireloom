// The pages the accessibility suite needs and the examples application does not have: a flow that is
// walked with the keyboard, the additional components, the same with every message replaced, and the two samples
// of docs/guides/accessibility.md.
import { Component, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouterOutlet, provideRouter } from '@angular/router';
import { provideWireloom, withMessages } from '@wireloom/core';
import { AccessibleEditor } from '../../../../apps/docs/src/samples/accessible-editor';
import { AccessibleHeadlessFlow } from '../../../../apps/docs/src/samples/accessible-headless-flow';
import { Components } from './components';
import { translated } from './translated';
import { Walkthrough } from './walkthrough';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
class App {}

bootstrapApplication(App, {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter([
      { path: 'walkthrough', component: Walkthrough },
      { path: 'components', component: Components },
      { path: 'editor', component: AccessibleEditor },
      { path: 'headless', component: AccessibleHeadlessFlow },
      { path: 'translated', component: Components, providers: [provideWireloom(withMessages(translated))] },
    ]),
  ],
}).catch((error: unknown) => {
  console.error(error);
});
