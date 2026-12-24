import { ApplicationRef, Component, ViewEncapsulation, viewChild } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Page } from './grouping-page.test-d';
import { WlGrouping } from './public-api';

/** A diagram as it was saved: `g` was collapsed, with its child `a`, whose edge to `out` ends at the group. */
const saved = (): { nodes: Node[]; edges: Edge[] } => ({
  nodes: [
    {
      id: 'g',
      type: 'default',
      position: { x: 0, y: 0 },
      width: 150,
      height: 40,
      measured: { width: 150, height: 40 },
      data: {
        label: 'Group',
        wlGrouping: { id: 'g', collapsed: 'children', open: { type: 'group', size: { width: 300, height: 200 } } },
      },
    },
    {
      id: 'a',
      parentId: 'g',
      position: { x: 20, y: 100 },
      hidden: true,
      data: { label: 'A', wlGrouping: { id: 'a', hidden: null } },
    },
    { id: 'out', position: { x: 0, y: 300 }, width: 150, height: 40, data: { label: 'Out' } },
  ],
  edges: [
    {
      id: 'a-out',
      source: 'g',
      target: 'out',
      data: { wlGrouping: { bare: true, source: { id: 'a', shown: 'g' } } },
    },
  ],
});

@Component({
  selector: 'app-root',
  imports: [WlGrouping, Wireloom],
  template: `<wire-loom
    wlGrouping
    style="display: block; width: 800px; height: 600px"
    [(nodes)]="nodes"
    [(edges)]="edges"
  />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App extends Page {
  readonly grouping = viewChild.required(WlGrouping);

  constructor() {
    super();
    this.nodes.set(saved().nodes);
    this.edges.set(saved().edges);
  }
}

const element = (id: string) => document.querySelector<HTMLElement>(`[data-id="${id}"]`);
const ids = (root: ParentNode) =>
  [...root.querySelectorAll<HTMLElement>('.angular-flow__node')].map(({ dataset }) => dataset['id']);

it('renders a collapsed group collapsed on the server, and the browser takes it over and opens it', async () => {
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  expect(ids(parsed)).toEqual(['g', 'out']);
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const [group, line] = [element('g'), element('a-out')];
  expect(group?.textContent).toContain('Group');

  const errors = vi.spyOn(console, 'error');
  const warnings = vi.spyOn(console, 'warn');
  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect(element('g')).toBe(group);
  if (line) expect(element('a-out')).toBe(line);
  const page = app.components[0]?.instance as App;
  await expect.poll(() => element('a-out')?.querySelector('path')).toBeTruthy();

  page.grouping().toggle('g');
  await settled();
  expect(ids(document)).toEqual(['g', 'a', 'out']);
  // The browser measures the child for the first time, and its edge is drawn from there.
  await expect.poll(() => page.nodes().find(({ id }) => id === 'a')?.measured?.width).toBeGreaterThan(0);
  expect(page.edges()).toEqual([{ id: 'a-out', source: 'a', target: 'out' }]);
  await expect.poll(() => element('a-out')?.querySelector('path')).toBeTruthy();
  expect(element('g')?.getBoundingClientRect()).toMatchObject({ width: 300, height: 200 });

  const start = element('out')?.getBoundingClientRect();
  if (!start) throw new Error('No node.');
  const pointer = (type: string, x: number, y: number) =>
    (document.elementFromPoint(start.x + 5, start.y + 5) ?? document).dispatchEvent(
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
  pointer('pointerdown', 0, 0);
  for (const step of [0.2, 0.6, 1]) pointer('pointermove', 100 * step, -250 * step);
  await settled();
  const before = element('out')?.getBoundingClientRect();
  pointer('pointerup', 100, -250);
  await settled();
  expect(page.nodes().find(({ id }) => id === 'out')?.parentId).toBe('g');
  // The nodes with parents are drawn at the same place.
  const after = element('out')?.getBoundingClientRect();
  expect(after?.x).toBeCloseTo(before?.x ?? NaN, 3);
  expect(after?.y).toBeCloseTo(before?.y ?? NaN, 3);

  page.grouping().toggle('g');
  await settled();
  expect(ids(document)).toEqual(['g']);
  expect(errors).not.toHaveBeenCalled();
  // The server application was on this page too, which the replay of events warns about.
  expect(warnings.mock.calls.filter(([text]) => !String(text).startsWith('NG0511'))).toEqual([]);
  app.destroy();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});
