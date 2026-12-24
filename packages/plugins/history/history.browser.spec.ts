import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import { Page, Tools } from './history-page.test-d';
import { WlHistory } from './public-api';

@Component({
  selector: 'app-root',
  imports: [Tools, WlHistory, Wireloom],
  template: `<wire-loom
    wlHistory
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

it('is quiet on the server, is hydrated without a mismatch, and has no step from the first render', async () => {
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const undo = button('undo');
  expect(undo?.disabled).toBe(true);
  expect(button('redo')?.disabled).toBe(true);

  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(button('undo')).toBe(undo);
  const [component] = app.components;
  const page = component?.instance as App;
  // The browser measures every node, which is a transaction too.
  await expect.poll(() => page.nodes().every(({ measured }) => measured)).toBe(true);
  await settled();
  expect(undo?.disabled).toBe(true);

  const start = document.querySelector('[data-id="a"]')?.getBoundingClientRect();
  if (!start) throw new Error('No node.');
  const pointer = (type: string, x: number) =>
    (document.elementFromPoint(start.x + 5, start.y + 5) ?? document).dispatchEvent(
      new PointerEvent(type, {
        clientX: start.x + 5 + x,
        clientY: start.y + 5,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        isPrimary: true,
        pointerId: 1,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  pointer('pointerdown', 0);
  for (const x of [10, 60, 110]) pointer('pointermove', x);
  pointer('pointerup', 110);
  await settled();
  expect(page.nodes()[0]?.position.x).toBeGreaterThan(50);
  expect(undo?.disabled).toBe(false);
  undo?.click();
  await settled();
  expect(page.nodes()[0]?.position.x).toBe(0);
  expect(undo?.disabled).toBe(true);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  errors.mockRestore();
  document.body.replaceChildren();
});
