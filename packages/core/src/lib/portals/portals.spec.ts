import { Component, Directive, inject, input, signal, type Provider } from '@angular/core';
import type { Edge } from '@wireloom/kernel';
import {
  EDGE_CONTEXT,
  EdgesState,
  ElementRegistry,
  FLOW_OVERRIDES,
  FlowProvider,
  InputPipeline,
  Keymap,
  SelectionState,
  WlEdgeView,
  WlFlow,
  WlPortal,
  WlPortalOutlet,
  injectEdgeContext,
  type EdgeContext,
  type FlowPart,
  type TargetEvent,
} from '@wireloom/primitives';
import { fake, provideFake, render, renderOnServer } from '../../../../primitives/src/lib/testing-internal';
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

  describe('selects its edge', () => {
    /** Renders the page with one edge in the state and returns what a click writes to the selection. */
    async function setup(edge: Partial<Edge>, adding = false) {
      const written: string[] = [];
      const clicks = new Set<(event: TargetEvent) => void>();
      const parts = new Map<Element, () => FlowPart>();
      const write = (name: string) => (ids: object) => written.push(`${name} ${JSON.stringify(ids)}`);
      const page = await render(
        LabelPage,
        overrides([
          provideFake(EdgesState, {
            zIndex: () => 0,
            edge: (id) => ({ id, source: 's', target: 't', ...edge }),
          }),
          provideFake(SelectionState, {
            select: write('select'),
            deselect: write('deselect'),
            replace: write('replace'),
            setBoxActive: (active) => written.push(`box ${String(active)}`),
          }),
          provideFake(Keymap, { isActive: (key) => signal(key === 'multi-selection' && adding) }),
          provideFake(ElementRegistry, {
            register: (element, part) => {
              parts.set(element, typeof part === 'function' ? part : () => part);
              return () => parts.delete(element);
            },
          }),
          {
            provide: InputPipeline,
            useValue: fake(InputPipeline, {
              attach: () => () => undefined,
              onFocus: () => () => undefined,
              onTarget: (kind, type, handler) => {
                if (kind === 'custom' && type === 'click') clicks.add(handler);
                return () => clicks.delete(handler);
              },
            }),
          },
        ]),
      );
      const click = (index = 0) => {
        written.length = 0;
        const label = labels(page.host)[index];
        const part = label && parts.get(label)?.();
        if (!part) throw new Error('The label is not a part of the flow.');
        const event = { target: label.firstElementChild } as unknown as MouseEvent;
        for (const handler of [...clicks]) handler({ type: 'click', part, event } as TargetEvent);
        return [...written];
      };
      return { ...page, click, clicks, parts };
    }

    it('and only that, on a click', async () => {
      const { click } = await setup({});
      expect(click()).toEqual(['box false', 'replace {"edges":["a"]}']);
    });

    it('only when selectEdgeOnClick is set', async () => {
      const { click, component, fixture, host } = await setup({});
      expect(click(1)).toEqual([]);
      expect(labels(host).map((label) => label.style.cursor)).toEqual(['pointer', '']);
      component.select.set(false);
      await fixture.whenStable();
      expect(click()).toEqual([]);
    });

    it('keeps an edge that is selected already', async () => {
      const { click } = await setup({ selected: true });
      expect(click()).toEqual(['box false']);
    });

    it('adds to and takes from the selection with the multi-selection key', async () => {
      const { click } = await setup({}, true);
      expect(click()).toEqual(['box false', 'select {"edges":["a"]}']);
    });

    it('takes from the selection with the multi-selection key', async () => {
      const { click } = await setup({ selected: true }, true);
      expect(click()).toEqual(['box false', 'deselect {"edges":["a"]}']);
    });

    it('not when the edge cannot be selected', async () => {
      const { click } = await setup({ selectable: false });
      expect(click()).toEqual([]);
    });

    it('and leaves the input of the flow when it goes', async () => {
      const { clicks, fixture, parts } = await setup({});
      expect(parts.size).toBe(2);
      fixture.destroy();
      expect([clicks.size, parts.size]).toEqual([0, 0]);
    });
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
