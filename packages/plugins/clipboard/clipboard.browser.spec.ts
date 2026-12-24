import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import { Page, Tools, fakeClipboard, takeAway } from './clipboard-page.test-d';
import { WlClipboard } from './public-api';

@Component({
  selector: 'app-root',
  imports: [Tools, WlClipboard, Wireloom],
  template: `<wire-loom
    wlClipboard
    style="display: block; width: 800px; height: 600px"
    [(nodes)]="nodes"
    [(edges)]="edges"
    ><app-tools
  /></wire-loom>`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App extends Page {}

const button = (name: string) => document.querySelector<HTMLButtonElement>(`.${name}`);

it('does not touch the clipboard on the server, and is hydrated without a mismatch', async () => {
  const system = fakeClipboard();
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const [copy, paste] = [button('copy'), button('paste')];
  // On the server there is no clipboard, so there is nothing to paste either.
  expect([copy?.disabled, paste?.disabled]).toEqual([true, true]);

  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  const page = app.components[0]?.instance as App;
  await expect.poll(() => page.nodes().every(({ measured }) => measured)).toBe(true);
  await settled();
  expect(button('copy')).toBe(copy);
  expect([copy?.disabled, paste?.disabled]).toEqual([true, false]);

  page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id === 'group' })));
  await settled();
  copy?.click();
  await expect.poll(() => system.text).toContain('wireloom/elements');
  paste?.click();
  await expect.poll(() => page.nodes().length).toBe(8);
  await settled();
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  errors.mockRestore();
  takeAway();
  document.body.replaceChildren();
});
