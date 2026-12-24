import { ApplicationRef, Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Panel, Wireloom, type Node } from '@wireloom/core';
import { page as screen, userEvent } from 'vitest/browser';
import { WlDropZone, WlNodeSource } from './public-api';

@Component({
  selector: 'app-root',
  imports: [Panel, WlDropZone, WlNodeSource, Wireloom],
  template: `<div style="transform: translateX(0); overflow: hidden; width: 120px; height: 40px">
      <button type="button" class="source" wlNodeSource="default">Task</button>
    </div>
    <div style="width: 600px; height: 400px; margin-left: 200px">
      <wire-loom wlDropZone [(nodes)]="nodes">
        <wl-panel position="bottom-left"
          ><button type="button" class="inside" wlNodeSource="default">In</button></wl-panel
        >
      </wire-loom>
    </div>`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App {
  readonly nodes = signal<Node[]>([]);
}

const one = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`no ${selector}`);
  return found;
};

afterEach(() => {
  document.body.replaceChildren();
});

it('is quiet on the server, is hydrated without a mismatch, and drops and inserts where it says', async () => {
  await screen.viewport(1000, 800);
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(html).not.toContain('wl-drag-preview');
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const source = one('.source');

  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(one('.source')).toBe(source);
  const page = app.components[0]?.instance as App;

  // A pointer that is not down cannot be captured, and the events here are made by hand.
  source.setPointerCapture = () => undefined;
  const pointer = (type: string, x: number, y: number) =>
    source.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: y, buttons: 1, button: 0, isPrimary: true, pointerId: 1 }),
    );
  const flow = one('wire-loom').getBoundingClientRect();
  pointer('pointerdown', 10, 10);
  pointer('pointermove', flow.x + 300, flow.y + 100);
  await settled();
  // In the top layer, so the transformed and clipped panel around the source does not hold it.
  const preview = one('wl-drag-preview');
  expect(preview.matches(':popover-open')).toBe(true);
  const box = preview.getBoundingClientRect();
  expect([Math.round(box.x), Math.round(box.y)]).toEqual([Math.round(flow.x + 300), Math.round(flow.y + 100)]);
  pointer('pointerup', flow.x + 300, flow.y + 100);
  await expect.poll(() => page.nodes().length).toBe(1);
  expect(page.nodes()[0]?.position).toEqual({ x: 300, y: 100 });
  await settled();
  expect(document.querySelector('wl-drag-preview')).toBeNull();

  source.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.nodes().length).toBe(2);
  await userEvent.keyboard(' ');
  await expect.poll(() => page.nodes().length).toBe(3);
  expect(page.nodes()[1]?.position).toEqual({ x: 300, y: 200 });
  expect(page.nodes()[2]?.position).toEqual({ x: 320, y: 220 });

  // A palette in a panel of the flow: a drag from it does not pan, and a release on the panel adds nothing.
  const inside = one('.inside');
  const panel = inside.getBoundingClientRect();
  const viewport = one('.angular-flow__viewport').style.transform;
  inside.setPointerCapture = () => undefined;
  const drag = async (x: number, y: number) => {
    for (const [type, to] of [
      ['pointerdown', { x: panel.x + 5, y: panel.y + 5 }],
      ['pointermove', { x, y }],
      ['pointerup', { x, y }],
    ] as const) {
      inside.dispatchEvent(
        new PointerEvent(type, {
          clientX: to.x,
          clientY: to.y,
          buttons: 1,
          isPrimary: true,
          pointerId: 1,
          bubbles: true,
        }),
      );
    }
    await settled();
  };
  await drag(panel.x + 15, panel.y + 5);
  expect(page.nodes()).toHaveLength(3);
  await drag(flow.x + 100, flow.y + 100);
  await expect.poll(() => page.nodes().length).toBe(4);
  expect(one('.angular-flow__viewport').style.transform).toBe(viewport);

  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  errors.mockRestore();
});
