import { ApplicationRef, Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlFreehand, WlLasso, freehandNodeTypes } from './public-api';
import { strokeNode } from './stroke';

const stroke = strokeNode(
  'ink',
  [
    { x: 0, y: 100 },
    { x: 100, y: 200 },
  ],
  '#d33',
  4,
);

@Component({
  selector: 'app-root',
  imports: [WlFreehand, WlLasso, Wireloom],
  template: `<wire-loom
    wlLasso
    lassoMode="complement"
    [wlFreehand]="pen()"
    style="display: block; width: 400px; height: 600px"
    [nodeTypes]="nodeTypes"
    [(nodes)]="nodes"
    [(edges)]="edges"
  />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App {
  readonly pen = signal(false);
  readonly nodeTypes = freehandNodeTypes;
  readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 100, y: 100 }, data: { label: 'A' } }, stroke]);
  readonly edges = signal<Edge[]>([]);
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

const draw = (...points: (readonly [number, number])[]) => {
  const [first = [0, 0], ...rest] = points;
  pointer('pointerdown', ...first);
  for (const point of rest) pointer('pointermove', ...point);
  pointer('pointerup', ...(points.at(-1) ?? first));
};

it('renders strokes on the server, is hydrated without a mismatch, and both tools work then', async () => {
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
  const served = document.querySelector('.wl-freehand-line');
  expect(served?.getAttribute('d')).toBe('M2,2 L102,102');

  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(document.querySelector('.wl-freehand-line')).toBe(served);
  const page = app.components[0]?.instance as App;
  await expect.poll(() => page.nodes().every(({ measured }) => measured)).toBe(true);
  await settled();
  const flow = document.querySelector('wire-loom')?.getBoundingClientRect();
  if (!flow) throw new Error('No flow.');
  const at = (x: number, y: number) => [flow.x + x, flow.y + y] as const;

  // The box of the stroke covers this point, its line does not.
  expect(document.elementFromPoint(...at(80, 120))?.closest('wl-freehand-node')).toBeNull();
  expect(document.elementFromPoint(...at(50, 150))?.getAttribute('class')).toContain('wl-freehand');

  draw(at(40, 40), at(390, 40), at(390, 260), at(40, 260));
  await settled();
  expect(page.nodes().filter(({ selected }) => selected)).toHaveLength(1);
  expect(document.querySelector('.wl-lasso-line')).toBeNull();

  page.pen.set(true);
  await settled();
  draw(at(100, 300), at(200, 360), at(300, 300));
  await settled();
  expect(page.nodes().at(-1)?.type).toBe('freehand');
  const drawn = document.querySelectorAll('.wl-freehand-line')[1]?.getBoundingClientRect();
  expect(drawn?.x).toBeCloseTo(flow.x + 100, 0);
  expect(drawn?.width).toBeCloseTo(200, 0);
  // A second application on the page gets Angular's NG0511 about event replay, which is not this flow.
  expect(warnings.mock.calls.flat().filter((text) => !String(text).startsWith('NG0511'))).toEqual([]);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  document.body.replaceChildren();
});

/** 100 by 50 nodes, 200 apart and 80 below each other. */
const many = (): Node[] =>
  Array.from({ length: 5000 }, (_, index) => ({
    id: `n${String(index)}`,
    position: { x: (index % 100) * 200, y: Math.floor(index / 100) * 80 },
    width: 150,
    height: 40,
    data: {},
  }));

@Component({
  selector: 'app-root',
  imports: [WlLasso, Wireloom],
  template: `<wire-loom
    wlLasso
    lassoMode="complement"
    onlyRenderVisibleElements
    style="display: block; width: 400px; height: 600px"
    [fitView]="fit"
    [minZoom]="0.01"
    [(nodes)]="nodes"
  />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Large {
  static fit = false;
  readonly fit = Large.fit;
  readonly nodes = signal<Node[]>(many());
}

/**
 * Releases a lasso around a rectangle of the screen over 5,000 nodes, and prints how long it takes. The times are
 * printed and not asserted: a busy machine would fail the test.
 *
 * @returns how many nodes are selected
 */
async function timed(
  name: string,
  fit: boolean,
  [left, top, right, bottom]: readonly [number, number, number, number],
): Promise<number> {
  Large.fit = fit;
  document.body.innerHTML = '<app-root></app-root>';
  const app = await bootstrapApplication(Large);
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  const page = app.components[0]?.instance as Large;
  const zoomedOut = () => document.querySelector<HTMLElement>('.angular-flow__viewport')?.style.transform ?? '';
  if (fit) await expect.poll(zoomedOut, { timeout: 60_000 }).toContain('scale(0.0');
  await settled();
  const flow = document.querySelector('wire-loom')?.getBoundingClientRect();
  if (!flow) throw new Error('No flow.');
  const corners: (readonly [number, number])[] = [
    [flow.x + left, flow.y + top],
    [flow.x + right, flow.y + top],
    [flow.x + right, flow.y + bottom],
    [flow.x + left, flow.y + bottom],
  ];
  pointer('pointerdown', ...(corners[0] ?? [0, 0]));
  for (const corner of corners) pointer('pointermove', ...corner);
  const from = performance.now();
  pointer('pointerup', flow.x + left, flow.y + bottom);
  const handled = performance.now() - from;
  await settled();
  const rendered = performance.now() - from;
  const count = page.nodes().filter(({ selected }) => selected).length;
  console.info(
    `${name}: ${String(count)} selected, ${handled.toFixed(1)} ms in the release, ${rendered.toFixed(1)} ms until stable`,
  );
  app.destroy();
  document.body.replaceChildren();
  return count;
}

it('selects in a flow of 5,000 nodes, a corner of it and all of it', { timeout: 180_000 }, async () => {
  // The press is between two nodes: on a node it would drag the node.
  expect(await timed('a corner', false, [170, 50, 390, 500])).toBe(5);
  expect(await timed('all', true, [2, 2, 398, 598])).toBe(5000);
});
