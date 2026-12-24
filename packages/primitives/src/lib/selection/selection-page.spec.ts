// The rectangle and the box on markup of an application, what the server renders, and the views that run.
import { Component, inject, signal, viewChild } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import { InputPipeline, Keymap, NodesState, SelectionState, ViewportState } from '../contracts';
import { WlEdge, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlNode, injectNodeContext } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { WlPane } from '../pane';
import { FlowProvider } from '../scope/flow-provider';
import {
  RenderCounter,
  SampleDriver,
  chainEdges,
  fake,
  gridNodes,
  render,
  renderOnServer,
  testNode,
} from '../testing-internal';
import { EDGE_CONTEXT, ENTITY_ORIGIN, FLOW_OVERRIDES } from '../tokens';
import type { FlowSelection } from '../types';
import { WlViewport } from '../viewport';
import { WlNodesSelection, WlSelectionBox, injectOnSelectionChange } from './index';

@Component({ selector: 'app-listener', template: '{{ count() }}' })
class Listener {
  protected readonly count = signal(0);
  constructor() {
    injectOnSelectionChange(({ nodes }) => {
      this.count.set(nodes.length);
      heard.push(nodes.map(({ id }) => id));
    });
  }
}
const heard: string[][] = [];

@Component({
  selector: 'app-page',
  imports: [Listener, ShownNodes, WlFlow, WlNode, WlNodesSelection, WlPane, WlSelectionBox, WlViewport],
  template: `
    <div wlFlow [(appNodes)]="nodes" [disableKeyboardA11y]="silent()" (selectionChange)="told.push($event)">
      <main wlPane>
        <div wlViewport>
          @for (node of nodes(); track node.id) {
            <article wlNode [id]="node.id"></article>
          }
        </div>
        <b wlSelectionBox #box="wlSelectionBox">{{ box.rect() !== null }}</b>
        @if (selection().boxActive()) {
          <i wlNodesSelection #around="wlNodesSelection">{{ around.active() }}</i>
        }
      </main>
      @if (listening()) {
        <app-listener />
      }
    </div>
  `,
})
class Page {
  readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0, { selected: true }), testNode('b', 200, 100)]);
  readonly silent = signal(false);
  readonly listening = signal(true);
  readonly told: FlowSelection[] = [];
  readonly selection = viewChild.required(WlFlow, { read: SelectionState });
  readonly viewport = viewChild.required(WlFlow, { read: ViewportState });
}

describe('wlSelectionBox and wlNodesSelection', () => {
  it('place themselves', async () => {
    const { component, element, fixture, host } = await render(Page);
    expect(element('b').textContent).toBe('false');
    expect(element('b').style.transform).toBe('');
    component.selection().setRect({ startX: 0, startY: 0, x: 10, y: 20, width: 30, height: 40 });
    await component.viewport().setViewport({ x: 5, y: 6, zoom: 2 });
    component.selection().select({ nodes: ['b'] });
    component.selection().setBoxActive(true);
    await fixture.whenStable();
    const { style } = element('b');
    expect([style.width, style.height, style.transform]).toEqual(['30px', '40px', 'translate(10px, 20px)']);
    const around = element('i');
    expect(around.className).toBe('wl-nodes-selection');
    expect([around.style.width, around.style.height]).toEqual(['300px', '140px']);
    expect(around.style.transform).toMatch(/^translate\(5px, 6px\) scale\(2\) translate\(0px(, 0px)?\)$/);
    component.nodes.update((nodes) => nodes.map((node) => ({ ...node, position: { x: 50, y: 60 } })));
    await component.viewport().setViewport({ x: 1, y: 2, zoom: 1 });
    await fixture.whenStable();
    expect(around.style.transform).toBe('translate(1px, 2px) scale(1) translate(50px, 60px)');
    expect(around.style.width).toBe('100px');
    component.selection().clear();
    await fixture.whenStable();
    expect(host.querySelector('i')).toBeNull();
  });

  it.each([false, true])('takes the focus when it appears, unless disableKeyboardA11y is %s', async (silent) => {
    const { component, element, fixture, host } = await render(Page);
    document.body.append(host);
    component.silent.set(silent);
    component.selection().setBoxActive(true);
    await fixture.whenStable();
    expect(document.activeElement === element('i')).toBe(!silent);
    expect(element('i').getAttribute('tabindex')).toBe(silent ? null : '-1');
    host.remove();
  });
});

describe('a selection in a page', () => {
  it('is there from the first render, and is told to the output and to a child until it goes', async () => {
    heard.length = 0;
    const { component, fixture } = await render(Page);
    expect(component.selection().nodeIds()).toEqual(['a']);
    expect(heard).toEqual([['a']]);
    component.selection().replace({ nodes: ['b'] });
    await fixture.whenStable();
    expect(component.nodes().map(({ selected }) => Boolean(selected))).toEqual([false, true]);
    expect(heard).toEqual([['a'], ['b']]);
    component.listening.set(false);
    await fixture.whenStable();
    component.selection().clear();
    await fixture.whenStable();
    expect(heard).toHaveLength(2);
    expect(component.told.map(({ nodes }) => nodes.map(({ id }) => id))).toEqual([['a'], ['b'], []]);
  });

  it('is rendered on the server, where nothing listens and nothing is told', async () => {
    heard.length = 0;
    const html = await renderOnServer(Page);
    expect(html).toMatch(/<main[^>]* class="wl-pane"/);
    expect(html).toContain('class="wl-selection-box"');
    expect(heard).toEqual([]);
  });
});

const renders = new RenderCounter();

@Component({ selector: 'app-card', template: `{{ count() }}{{ node.selected() }}` })
class Card {
  protected readonly node = injectNodeContext();
  protected readonly count = () => renders.count(this.node.id());
}

@Component({
  selector: 'g[appLine]',
  hostDirectives: [{ directive: WlEdge, inputs: ['id'] }],
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  template: `<svg:path [attr.d]="edge.path()" />
    {{ count() }}{{ context.selected() }}`,
})
class Line {
  protected readonly edge = inject(WlEdge);
  protected readonly context = inject(EDGE_CONTEXT);
  protected readonly count = () => renders.count(this.edge.id());
}

@Component({
  imports: [Card, FlowProvider, Line, WlEdgeLayer, WlFlow, WlNode],
  template: `
    <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div wlFlow [autoPanOnSelection]="false">
        <svg wlEdgeLayer>
          @for (edge of edges; track edge.id) {
            <g appLine [id]="edge.id"></g>
          }
        </svg>
        @for (node of nodes; track node.id) {
          <div wlNode [id]="node.id"><app-card /></div>
        }
      </div>
    </wl-flow-provider>
  `,
  providers: [
    { provide: ENTITY_ORIGIN, useValue: 'array' },
    { provide: FLOW_OVERRIDES, useFactory: () => [{ provide: Keymap, useValue: keymap }] },
  ],
})
class LargePage {
  readonly nodes = gridNodes(2000);
  readonly edges: Edge[] = chainEdges(this.nodes);
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
  readonly state = viewChild.required(WlFlow, { read: NodesState });
}
const keymap = fake(Keymap, { isActive: (key) => signal(key === 'selection') });

describe('the views that run during a marquee', () => {
  it('are the ones of the nodes and edges that changed', async () => {
    const { fixture, component } = await render(LargePage);
    const driver = new SampleDriver(component.pipeline(), new ManualClock());
    component
      .state()
      .setMeasurements(component.nodes.map(({ id }) => ({ id, dimensions: { width: 100, height: 40 } })));
    await fixture.whenStable();
    renders.take();
    driver.down({ x: -10, y: -10 });
    driver.move({ x: 110, y: 50 });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ n0: 1, e0: 1 });
    driver.move({ x: 120, y: 60 });
    await fixture.whenStable();
    expect(renders.take()).toEqual({});
    driver.move({ x: 260, y: 60 });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ n1: 1, e1: 1 });
    driver.up();
    await fixture.whenStable();
    expect(renders.take()).toEqual({});
  }, 60_000);
});
