import { ApplicationRef, Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, type Edge, type Node, type Viewport } from '@wireloom/core';
import { WlEditableEdges } from './public-api';

@Component({
  selector: 'app-root',
  imports: [WlEditableEdges, Wireloom],
  template: `<wire-loom
    wlEditableEdges
    style="display: block; width: 400px; height: 500px"
    [(nodes)]="nodes"
    [(edges)]="edges"
    [(viewport)]="viewport"
  />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App {
  readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  // With a size and handles, so the server can draw the edge.
  readonly nodes = signal<Node[]>([
    {
      id: 'a',
      position: { x: 20, y: 20 },
      width: 100,
      height: 40,
      handles: [{ type: 'source', position: 'bottom', x: 50, y: 40 }] as NonNullable<Node['handles']>,
      data: { label: 'A' },
    },
    {
      id: 'b',
      position: { x: 220, y: 400 },
      width: 100,
      height: 40,
      handles: [{ type: 'target', position: 'top', x: 50, y: 0 }] as NonNullable<Node['handles']>,
      data: { label: 'B' },
    },
  ]);
  readonly edges = signal<Edge[]>([
    {
      id: 'ab',
      source: 'a',
      target: 'b',
      type: 'editable-linear',
      selected: true,
      pathOptions: {
        points: [
          { x: 70, y: 200 },
          { x: 270, y: 200 },
        ],
      },
    },
  ]);
}

const pointer = (type: string, x: number, y: number) =>
  (document.elementFromPoint(x, y) ?? document).dispatchEvent(
    new PointerEvent(type, {
      clientX: x,
      clientY: y,
      button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' ? 0 : 1,
      isPrimary: true,
      pointerId: 1,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );

it('is drawn by the server with its controls, hydrated without a mismatch, and edited then', async () => {
  const providers = [provideClientHydration()];
  const warnings = vi.spyOn(console, 'warn');
  const errors = vi.spyOn(console, 'error');
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const line = () => document.querySelector('.angular-flow__edge-path')?.getAttribute('d');
  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('.wl-edge-point')];
  expect(line()).toContain('L70,200 L270,200 L');
  const served = buttons();
  expect(served).toHaveLength(5);

  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(buttons()).toEqual(served);
  const page = app.components[0]?.instance as App;
  await expect.poll(() => page.nodes().every(({ measured }) => measured)).toBe(true);
  await settled();
  const flow = document.querySelector('wire-loom')?.getBoundingClientRect();
  if (!flow) throw new Error('No flow.');
  const points = () => page.edges()[0]?.pathOptions?.points;
  const named = (name: string) => {
    const found = buttons().find((button) => button.getAttribute('aria-label')?.startsWith(name));
    if (!found) throw new Error(`No ${name}.`);
    return found;
  };

  // As large on the screen at every zoom, around the point.
  for (const zoom of [0.5, 1.5, 1]) {
    page.viewport.set({ x: 0, y: 0, zoom });
    await settled();
    const { x, y, width, height } = named('Control point 1').getBoundingClientRect();
    expect(width).toBeCloseTo(24, 1);
    expect(height).toBeCloseTo(24, 1);
    expect(x + width / 2 - flow.x).toBeCloseTo(70 * zoom, 1);
    expect(y + height / 2 - flow.y).toBeCloseTo(200 * zoom, 1);
    expect(document.elementFromPoint(x + 3, y + height / 2)?.closest('button')).toBe(named('Control point 1'));
  }

  const drag = async (from: readonly [number, number], to: readonly [number, number]) => {
    pointer('pointerdown', flow.x + from[0], flow.y + from[1]);
    pointer('pointermove', flow.x + (from[0] + to[0]) / 2, flow.y + (from[1] + to[1]) / 2);
    await settled();
    pointer('pointermove', flow.x + to[0], flow.y + to[1]);
    pointer('pointerup', flow.x + to[0], flow.y + to[1]);
    await settled();
  };
  await drag([70, 200], [90, 260]);
  expect(points()).toEqual([
    { x: 90, y: 260 },
    { x: 270, y: 200 },
  ]);
  // From between two: the pressed button stays, though the drag adds a point.
  await drag([180, 230], [180, 300]);
  expect(points()).toEqual([
    { x: 90, y: 260 },
    { x: 180, y: 300 },
    { x: 270, y: 200 },
  ]);

  // The focus follows, also when the element that has it is the one that goes.
  named('Control point 3').focus();
  const press = async (key: string) => {
    const init = { key, code: key, bubbles: true, cancelable: true };
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', init));
    document.activeElement?.dispatchEvent(new KeyboardEvent('keyup', init));
    await settled();
  };
  const active = () => document.activeElement?.getAttribute('aria-label');
  await press('Delete');
  expect(active()).toBe('Control point 2 of 2');
  await press('Backspace');
  expect(active()).toBe('Control point 1 of 1');
  await press('Delete');
  expect(active()).toBe('Add control point 1');
  await press('Delete');
  expect(page.edges()).toHaveLength(1);
  named('Add control point 1').click();
  await settled();
  expect(active()).toBe('Control point 1 of 1');
  await press('Escape');
  expect(document.activeElement?.getAttribute('data-id')).toBe('ab');

  // A second application on the page gets Angular's NG0511 about event replay, which is not this flow.
  expect(warnings.mock.calls.flat().filter((text) => !String(text).startsWith('NG0511'))).toEqual([]);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  document.body.replaceChildren();
});
