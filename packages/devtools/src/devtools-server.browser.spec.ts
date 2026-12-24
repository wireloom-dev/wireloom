// The developer tools on the server, and what the browser makes of that. In a file of its own, because a server render
// in the page of a test leaves things behind.
import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Panel, Wireloom } from '@wireloom/core';
import { Graph } from './devtools-page.test-d';
import { Devtools, provideDevtools } from './public-api';

const template = `<div style="width: 1000px; height: 700px">
  <wire-loom id="flow" [(nodes)]="nodes" [(edges)]="edges">
    <wl-panel position="top-right"><wl-devtools [(open)]="open" /></wl-panel>
  </wire-loom>
</div>`;

@Component({
  selector: 'app-root',
  imports: [Devtools, Panel, Wireloom],
  template,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page extends Graph {}

@Component({
  selector: 'app-root',
  imports: [Devtools, Panel, Wireloom],
  providers: [provideDevtools()],
  template,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class InProduction extends Page {}

describe('the server', () => {
  it.each([Page, InProduction])('renders nothing of it, and hydrates without a mismatch', async (type) => {
    const providers = [provideClientHydration()];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(type, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    expect(html).toMatch(/<wl-devtools[^>]*>(<!--[^>]*-->)?<\/wl-devtools>/);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((child) => document.importNode(child, true)));
    const errors = vi.spyOn(console, 'error');
    const app = await bootstrapApplication(type, { providers });
    await app.injector.get(ApplicationRef).whenStable();
    await expect.poll(() => document.querySelectorAll('[role=tab]').length).toBe(7);
    expect(errors).not.toHaveBeenCalled();
    app.destroy();
    errors.mockRestore();
  });
});
