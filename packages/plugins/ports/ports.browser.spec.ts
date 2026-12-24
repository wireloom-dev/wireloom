import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import { Page, Why, edge } from './ports-page.test-d';
import { WlPorts } from './public-api';

@Component({
  selector: 'app-root',
  imports: [Why, WlPorts, Wireloom],
  template: `<wire-loom
    style="display: block; width: 1300px; height: 400px"
    [wlPorts]="types()"
    [nodeTypes]="nodeTypes"
    [(nodes)]="nodes"
    [(edges)]="edges"
    ><app-why
  /></wire-loom>`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App extends Page {
  constructor() {
    super();
    this.edges.set([edge('int', 'num')]);
  }
}

it('is on the server what it is in the browser, and is hydrated without a mismatch', async () => {
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const port = document.querySelector('[data-id="num"] [data-wl-port="number"]');
  // The types, and what is full, are there for the stylesheet before a script has run.
  expect(port?.hasAttribute('data-wl-port-full')).toBe(true);
  expect(document.querySelectorAll('[data-wl-port-full]')).toHaveLength(1);
  expect(document.querySelectorAll('[data-wl-port-fits]')).toHaveLength(0);

  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  await app.injector.get(ApplicationRef).whenStable();
  expect(document.querySelector('[data-id="num"] [data-wl-port="number"]')).toBe(port);
  expect(port?.hasAttribute('data-wl-port-full')).toBe(true);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  errors.mockRestore();
  document.body.replaceChildren();
});
