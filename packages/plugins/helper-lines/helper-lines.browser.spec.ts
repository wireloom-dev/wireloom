import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import { Page } from './helper-lines-page.test-d';
import { WlHelperLines } from './public-api';

@Component({
  selector: 'app-root',
  imports: [WlHelperLines, Wireloom],
  template: `<wire-loom
    wlHelperLines
    style="display: block; width: 800px; height: 600px"
    [defaultViewport]="{ x: 0, y: 0, zoom: 1.5 }"
    [(nodes)]="nodes"
    [(edges)]="edges"
  />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App extends Page {}

const lines = () => document.querySelector<SVGElement>('.wl-helper-lines');

it('draws nothing on the server, is hydrated without a mismatch, and snaps under a real pointer', async () => {
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(html).toContain('data-id="a"');
  expect(html).not.toContain('class="wl-helper-lines"');
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const flow = document.querySelector('wire-loom');

  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(document.querySelector('wire-loom')).toBe(flow);
  const [component] = app.components;
  const page = component?.instance as App;
  await expect.poll(() => page.nodes().every(({ measured }) => measured)).toBe(true);
  await settled();
  expect(lines()).toBeNull();

  const node = document.querySelector('[data-id="a"]');
  const start = node?.getBoundingClientRect();
  if (!node || !start) throw new Error('No node.');
  const pointer = (type: string, x: number, y: number) =>
    node.dispatchEvent(
      new PointerEvent(type, {
        clientX: start.x + 5 + x,
        clientY: start.y + 5 + y,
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
  // 3 pixels of the screen from the left side of `b`.
  const wish = 211 * 1.5 - 3;
  pointer('pointerdown', 0, 0);
  pointer('pointermove', 2, 0);
  pointer('pointermove', wish + 2, 150);
  // A move waits for the next frame.
  await expect.poll(() => page.nodes()[0]?.position.x).toBe(211);
  await settled();
  const guide = lines()?.querySelector('path')?.getBoundingClientRect();
  const target = document.querySelector('[data-id="b"]')?.getBoundingClientRect();
  if (!guide || !target) throw new Error('No guide.');
  // From one side of the nodes to the other one, over both of them.
  expect(guide.left).toBeCloseTo(target.left, 0);
  expect(guide.right).toBeCloseTo(target.right, 0);
  expect(guide.bottom).toBeCloseTo(target.bottom, 0);
  expect(lines()?.contains(document.elementFromPoint(target.left, target.top - 20))).toBe(false);
  pointer('pointerup', wish + 2, 150);
  await settled();
  expect(lines()).toBeNull();
  expect(page.nodes()[0]?.position.x).toBe(211);

  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  errors.mockRestore();
  document.body.replaceChildren();
});
