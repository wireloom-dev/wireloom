import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { Edge } from '@wireloom/kernel';
import {
  FLOW_OVERRIDES,
  FlowMeasurer,
  InputPipeline,
  SelectionState,
  injectEdgeContext,
  type ElementIds,
} from '@wireloom/primitives';
import { userEvent } from 'vitest/browser';
import { fake, provideFake, render, testNode } from '../../primitives/src/lib/testing-internal';
import { Wireloom } from '@wireloom/core';
import { EdgeToolbar } from './public-api';

const nothing = () => undefined;
/** Nodes that are not measured keep the handles of their data, so their edges are drawn. */
const unmeasured = {
  provide: FlowMeasurer,
  useValue: fake(FlowMeasurer, {
    observeNode: () => nothing,
    observeContainer: () => nothing,
    request: nothing,
    flush: nothing,
    containerRect: () => null,
  }),
};

/** A custom edge with a toolbar at its middle. */
@Component({
  selector: 'g[appLink]',
  imports: [EdgeToolbar],
  template: `<svg:path [attr.d]="'M0 0L1 1'" />
    <wl-edge-toolbar [x]="x()" [y]="y()"
      ><button type="button" style="display: block; width: 30px; height: 20px">+</button></wl-edge-toolbar
    >`,
})
class Link {
  private readonly edge = injectEdgeContext();
  protected readonly x = computed(() => (this.edge.sourceX() + this.edge.targetX()) / 2);
  protected readonly y = computed(() => (this.edge.sourceY() + this.edge.targetY()) / 2);
}

const alignX = ['left', 'center', 'right'] as const;
const alignY = ['top', 'center', 'bottom'] as const;
const points = alignX.flatMap((x, column) =>
  alignY.map((y, row) => ({ id: `${x}-${y}`, alignX: x, alignY: y, x: 200 + column * 150, y: 100 + row * 100 })),
);

/** Takes the pipeline of the flow out of it, to hear what a click is on. */
@Component({ selector: 'app-probe', template: '' })
class Probe {
  readonly pipeline = inject(InputPipeline);
}

@Component({
  selector: 'app-root',
  imports: [EdgeToolbar, Probe, Wireloom],
  template: `
    <div style="width: 900px; height: 600px">
      <wire-loom [nodes]="nodes" [(edges)]="edges" [(viewport)]="viewport" [edgeTypes]="{ link: Link }">
        @for (point of points; track point.id) {
          <wl-edge-toolbar
            edgeId="plain"
            [isVisible]="true"
            [x]="point.x"
            [y]="point.y"
            [alignX]="point.alignX"
            [alignY]="point.alignY"
            ><div [attr.data-point]="point.id" style="width: 40px; height: 20px"></div
          ></wl-edge-toolbar>
        }
        <wl-edge-toolbar edgeId="plain" [isVisible]="true" x="20" y="400" alignX="left" selectEdgeOnClick
          ><button type="button" class="selects">select</button></wl-edge-toolbar
        >
        <app-probe />
      </wire-loom>
    </div>
  `,
  styleUrl: '../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  protected readonly Link = Link;
  protected readonly points = points;
  protected readonly nodes = [testNode('a', 0, 0), testNode('b', 100, 300)];
  readonly edges = signal<Edge[]>([
    { id: 'plain', source: 'a', target: 'b' },
    { id: 'custom', source: 'a', target: 'b', type: 'link', selected: true },
    { id: 'hidden', source: 'a', target: 'b', type: 'link' },
  ]);
  readonly viewport = signal({ x: 60, y: 60, zoom: 1 });
}

/** The point of every toolbar is where its alignment says, and its size does not change. */
function check({ x, y, zoom }: { x: number; y: number; zoom: number }): void {
  const flow = document.querySelector('wire-loom')?.getBoundingClientRect();
  if (!flow) throw new Error('There is no flow.');
  for (const point of points) {
    const box = document.querySelector(`[data-point="${point.id}"]`)?.parentElement?.getBoundingClientRect();
    if (!box) throw new Error(`There is no toolbar ${point.id}.`);
    expect(box.width).toBeCloseTo(40, 0);
    expect(box.height).toBeCloseTo(20, 0);
    const along = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
    expect(box.left + box.width * along[point.alignX]).toBeCloseTo(flow.left + x + point.x * zoom, 0);
    expect(box.top + box.height * along[point.alignY]).toBeCloseTo(flow.top + y + point.y * zoom, 0);
  }
}

describe('<wl-edge-toolbar> in a browser', () => {
  const written: ElementIds[] = [];
  const services = [
    unmeasured,
    // The selection is not built yet (WP-140).
    provideFake(SelectionState, {
      rect: signal(null),
      boxActive: signal(false),
      setBoxActive: () => undefined,
      replace: (elements) => written.push(elements),
    }),
  ];
  const page = () => render(Page, [{ provide: FLOW_OVERRIDES, useValue: services }]);
  beforeEach(() => written.splice(0));

  it('has the nine alignments at its point at every zoom, and keeps its size', async () => {
    const { component, fixture } = await page();
    check(component.viewport());
    component.viewport.set({ x: 20, y: 30, zoom: 0.6 });
    await fixture.whenStable();
    check(component.viewport());
  });

  it('selects its edge on a click only with selectEdgeOnClick, and is not the pane', async () => {
    const { fixture, element } = await page();
    const pipeline = fixture.debugElement.query((found) => found.name === 'app-probe').injector.get(Probe).pipeline;
    const root: unknown[] = [];
    pipeline.onTarget('root', 'click', () => root.push('root'));
    pipeline.onTarget('pane', 'click', () => root.push('pane'));
    const clicks: Event[] = [];
    element('.selects').addEventListener('click', (event) => clicks.push(event));

    await userEvent.click(element('[data-point="center-center"]'));
    expect(written).toEqual([]);
    await userEvent.click(element('.selects'));
    expect(written).toEqual([{ edges: ['plain'] }]);
    expect(clicks.length).toBe(1);
    expect(root).toEqual([]);
  });

  it('moves the viewport when it is dragged, as upstream', async () => {
    const { component, element } = await page();
    await userEvent.dragAndDrop(element('[data-point="left-top"]'), element('wire-loom'), {
      targetPosition: { x: 700, y: 500 },
    });
    expect(component.viewport()).not.toEqual({ x: 60, y: 60, zoom: 1 });
  });
});

describe('hydration of edge toolbars', () => {
  it('reports nothing, keeps every element, and shows a toolbar that was hidden', async () => {
    const providers = [provideClientHydration(), { provide: FLOW_OVERRIDES, useValue: [unmeasured] }];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('app-root, app-root *')];
    const toolbars = () => [...document.querySelectorAll('.angular-flow__edge-toolbar')];
    const server = elements();
    const before = toolbars().map((toolbar) => toolbar.getAttribute('data-id'));
    // Nine, the one that selects, and the one of the selected custom edge.
    expect(before.length).toBe(11);
    expect(before).toContain('custom');
    expect(document.querySelector('[ngh]')).not.toBeNull();

    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(document.body, { childList: true, subtree: true });
    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers });
    await app.whenStable();
    changes.push(...observer.takeRecords());
    observer.disconnect();

    expect(document.querySelector('[ngh]')).toBeNull();
    const now = elements();
    expect(now.length).toBe(server.length);
    expect(now.filter((element, index) => element !== server[index])).toEqual([]);
    const moved = changes.flatMap((change) => [...change.addedNodes, ...change.removedNodes]);
    expect(moved.filter((node) => node.nodeType === 1)).toEqual([]);
    expect(toolbars().map((toolbar) => toolbar.getAttribute('data-id'))).toEqual(before);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();

    const instance = app.components[0]?.instance as Page;
    instance.edges.update((edges) => edges.map((edge) => ({ ...edge, selected: edge.id === 'hidden' })));
    await app.whenStable();
    expect(document.querySelector('.angular-flow__edge-toolbar[data-id="hidden"]')?.textContent).toBe('+');
    app.destroy();
  });
});
