import { Component, Directive, inject, input, signal, type Provider } from '@angular/core';
import {
  EDGE_CONTEXT,
  EdgesState,
  ElementRegistry,
  FLOW_OVERRIDES,
  FlowProvider,
  WlEdgeView,
  WlFlow,
  WlPortal,
  WlPortalOutlet,
  injectEdgeContext,
  type EdgeContext,
  type FlowPart,
} from '@wireloom/primitives';
import { provideFake, render, renderOnServer } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { EdgeLabel, EdgeLabelRenderer, ViewportPortal } from './index';

/** An edge as a custom edge sees it: `wlEdgeView` and its context, without the state behind them. */
@Directive({
  selector: '[appEdge]',
  providers: [
    {
      provide: WlEdgeView,
      useFactory: () => ({
        id: inject(EdgeStub).appEdge,
        labelPosition: () => ({ x: 7, y: 8 }),
      }),
    },
    { provide: EDGE_CONTEXT, useFactory: () => ({ id: inject(EdgeStub).appEdge }) as Partial<EdgeContext> },
  ],
})
class EdgeStub {
  readonly appEdge = input.required<string>();
}

@Component({ selector: 'app-badge', template: 'edge {{ edge.id() }}' })
class Badge {
  protected readonly edge = injectEdgeContext();
}

@Component({
  selector: 'app-edge',
  imports: [Badge, EdgeLabelRenderer],
  template: `<svg:path d="M0 0L9 9" />
    <wl-edge-label-renderer
      ><p class="react"><app-badge /></p
    ></wl-edge-label-renderer>`,
})
class ReactEdge {}

@Component({
  selector: 'app-label-edge',
  imports: [Badge, EdgeLabel],
  template: `<svg:path d="M0 0L9 9" />
    <wl-edge-label
      [x]="x()"
      [y]="y()"
      [width]="width()"
      [height]="height()"
      [selectEdgeOnClick]="select()"
      [transparent]="transparent()"
      ><app-badge
    /></wl-edge-label>`,
})
class SvelteEdge {
  readonly x = input<number>();
  readonly y = input<number>();
  readonly width = input<number>();
  readonly height = input<number>();
  readonly select = input(false);
  readonly transparent = input(false);
}

@Component({
  imports: [EdgeStub, SvelteEdge, WlFlow, WlPortalOutlet],
  template: `
    <div wlFlow>
      <svg>
        <svg:g appEdge="a">
          <app-label-edge
            [x]="x()"
            [y]="20"
            [width]="width()"
            [height]="30"
            [select]="select()"
            [transparent]="transparent()"
          />
        </svg:g>
        <svg:g appEdge="b"><app-label-edge /></svg:g>
      </svg>
      <div class="labels" wlPortalOutlet="edge-labels"></div>
    </div>
  `,
})
class LabelPage {
  readonly x = signal(10);
  readonly width = signal<number | undefined>(40);
  readonly select = signal(true);
  readonly transparent = signal(false);
}

@Component({
  selector: 'app-toolbar',
  imports: [WlPortal],
  template: `<div *wlPortal="'root'" class="toolbar">toolbar</div>`,
})
class Toolbar {}

@Component({
  selector: 'app-page',
  imports: [EdgeStub, ReactEdge, Toolbar, ViewportPortal, Wireloom],
  template: `
    <wire-loom>
      <svg>
        <svg:g appEdge="a"><app-edge /></svg:g>
      </svg>
      <wl-viewport-portal><i class="front">front</i></wl-viewport-portal>
      <wl-viewport-portal [target]="target()"><i class="moving">moving</i></wl-viewport-portal>
      <app-toolbar />
    </wire-loom>
  `,
})
class FlowPage {
  readonly target = signal<'front' | 'back'>('back');
}

const layerOf = (element: Element) => element.parentElement?.className;

describe('<wl-edge-label-renderer>', () => {
  it('renders HTML in the label layer of the viewport and knows its edge', async () => {
    const { element } = await render(FlowPage);
    const label = element('.react');
    expect(layerOf(label)).toBe('angular-flow__edgelabel-renderer');
    expect(label.closest('.angular-flow__viewport')).not.toBeNull();
    expect(label.namespaceURI).toBe('http://www.w3.org/1999/xhtml');
    expect(label.textContent).toBe('edge a');
  });
});

describe('<wl-viewport-portal>', () => {
  it('renders in the viewport, in front by default and behind on request', async () => {
    const { component, element, fixture } = await render(FlowPage);
    expect(layerOf(element('.front'))).toBe('angular-flow__viewport-portal');
    expect(layerOf(element('.moving'))).toBe('angular-flow__viewport-back');
    expect(element('.front').closest('.angular-flow__viewport')).not.toBeNull();
    component.target.set('front');
    await fixture.whenStable();
    expect(layerOf(element('.moving'))).toBe('angular-flow__viewport-portal');
    expect(element('.angular-flow__viewport-back').childElementCount).toBe(0);
  });

  it('works from a custom node', async () => {
    @Component({
      selector: 'app-node',
      imports: [ViewportPortal],
      template: `<wl-viewport-portal><i class="from-node">of a node</i></wl-viewport-portal>`,
    })
    class Portaling {}
    @Component({
      imports: [Wireloom],
      template: '<wire-loom [nodes]="nodes" [nodeTypes]="types" />',
    })
    class Host {
      protected readonly nodes = [{ id: 'a', type: 'portaling', position: { x: 0, y: 0 }, data: {} }];
      protected readonly types = { portaling: Portaling };
    }
    const { element, fixture } = await render(Host);
    await fixture.whenStable();
    expect(layerOf(element('.from-node'))).toBe('angular-flow__viewport-portal');
    expect(element('.from-node').closest('.angular-flow__node')).toBeNull();
  });

  it('works next to the flow, inside a provider', async () => {
    @Component({
      imports: [FlowProvider, ViewportPortal, Wireloom],
      template: `
        <wl-flow-provider>
          <wl-viewport-portal><i>before</i></wl-viewport-portal>
          <wire-loom />
          <wl-viewport-portal><i>after</i></wl-viewport-portal>
        </wl-flow-provider>
      `,
    })
    class Siblings {}
    const { element } = await render(Siblings);
    expect(element('.angular-flow__viewport-portal').textContent).toBe('beforeafter');
  });
});

describe('<wl-edge-label>', () => {
  const labels = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('.labels > .angular-flow__edge-label')];

  it('centres its content on a point, with the size it is given', async () => {
    const { component, fixture, host } = await render(LabelPage);
    const [a] = labels(host);
    expect(a?.textContent.trim()).toBe('edge a');
    expect(a?.style.transform).toBe('translate(-50%, -50%) translate(10px, 20px)');
    expect([a?.style.width, a?.style.height]).toEqual(['40px', '30px']);
    component.x.set(11);
    component.width.set(undefined);
    await fixture.whenStable();
    expect(a?.style.transform).toBe('translate(-50%, -50%) translate(11px, 20px)');
    expect(a?.style.width).toBe('');
  });

  it('is in the middle of its edge without a point', async () => {
    const { host } = await render(LabelPage);
    expect(labels(host)[1]?.style.transform).toBe('translate(-50%, -50%) translate(7px, 8px)');
  });

  it('says that it is transparent', async () => {
    const { component, fixture, host } = await render(LabelPage);
    const [a] = labels(host);
    expect(a?.className).toBe('angular-flow__edge-label');
    component.transparent.set(true);
    await fixture.whenStable();
    expect(a?.className).toBe('angular-flow__edge-label transparent');
  });

  it('is stacked like its edge', async () => {
    const { host } = await render(
      LabelPage,
      overrides([provideFake(EdgesState, { selectedIds: signal([]), zIndex: (id) => (id === 'a' ? 5 : 0) })]),
    );
    expect(labels(host).map((label) => label.style.zIndex)).toEqual(['5', '0']);
  });

  it('is a part of the flow that selects its edge when selectEdgeOnClick is set, until it goes', async () => {
    const parts = new Map<Element, () => FlowPart>();
    const { component, fixture, host } = await render(
      LabelPage,
      overrides([
        provideFake(EdgesState, { selectedIds: signal([]), zIndex: () => 0 }),
        provideFake(ElementRegistry, {
          register: (element, part) => {
            parts.set(element, typeof part === 'function' ? part : () => part);
            return () => parts.delete(element);
          },
        }),
      ]),
    );
    const partOf = (label: Element) => parts.get(label)?.();
    const label = { kind: 'custom', name: 'wireloom:edge-label' };
    expect(labels(host).map(partOf)).toEqual([
      { ...label, id: 'a', selectsEdge: true },
      { ...label, id: 'b', selectsEdge: false },
    ]);
    expect(labels(host).map(({ style }) => style.cursor)).toEqual(['pointer', '']);
    component.select.set(false);
    await fixture.whenStable();
    expect(labels(host).map(partOf)).toMatchObject([{ selectsEdge: false }, { selectsEdge: false }]);
    fixture.destroy();
    expect(parts.size).toBe(0);
  });
});

describe('the root layer', () => {
  it('is outside the viewport', async () => {
    const { element } = await render(FlowPage);
    expect(element('.toolbar').closest('.angular-flow__viewport')).toBeNull();
    expect(element('.toolbar').closest('.angular-flow__renderer')).not.toBeNull();
  });
});

describe('on the server', () => {
  it('has everything in its layer', async () => {
    const page = new DOMParser().parseFromString(await renderOnServer(FlowPage), 'text/html');
    const layers = ['.react', '.front', '.moving'].map((selector) => {
      const element = page.querySelector(selector);
      return element && layerOf(element);
    });
    expect(layers).toEqual([
      'angular-flow__edgelabel-renderer',
      'angular-flow__viewport-portal',
      'angular-flow__viewport-back',
    ]);
    expect(page.querySelector('.toolbar')?.closest('.angular-flow__viewport')).toBeNull();
  });
});

function overrides(services: readonly Provider[]): Provider[] {
  return [{ provide: FLOW_OVERRIDES, useValue: services }];
}
