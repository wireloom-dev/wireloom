import { Component, computed, inject, signal } from '@angular/core';
import { getEdgeToolbarTransform, type Edge, type Node } from '@wireloom/kernel';
import {
  FLOW_OVERRIDES,
  FlowMeasurer,
  NodesState,
  ViewportState,
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlNode,
  WlPortalOutlet,
  injectEdgeContext,
} from '@wireloom/primitives';
import { fake, render, renderOnServer, testNode } from '../../primitives/src/lib/testing-internal';
import { WlEdgeType, Wireloom } from '@wireloom/core';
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
const providers = [{ provide: FLOW_OVERRIDES, useValue: [unmeasured] }];

/** A custom edge with a toolbar without `edgeId`, whose content reads the edge around it. */
@Component({ selector: 'app-title', template: '{{ edge.id() }}' })
class Title {
  protected readonly edge = injectEdgeContext();
}

@Component({
  selector: 'g[appLink]',
  imports: [EdgeToolbar, Title],
  template: `<svg:path [attr.d]="'M0 0L1 1'" />
    <wl-edge-toolbar [x]="x()" y="7" [isVisible]="show()"><app-title /></wl-edge-toolbar>`,
})
class Link {
  private readonly edge = injectEdgeContext();
  protected readonly x = computed(() => this.edge.sourceX());
  protected readonly show = computed(() => this.edge.data()?.['show'] as boolean | undefined);
}

const nodes: Node[] = [testNode('a', 0, 0), testNode('b', 200, 200, { zIndex: 4 })];
const link = (id: string, fields: Partial<Edge> = {}): Edge => ({
  id,
  source: 'a',
  target: 'b',
  type: 'link',
  ...fields,
});

@Component({
  imports: [EdgeToolbar, WlEdgeType, Wireloom],
  template: `
    <wire-loom [nodes]="nodes" [(edges)]="edges" [edgeTypes]="{ link: Link }">
      <ng-template wlEdgeType="templated">
        <svg:path d="M0 0L1 1" />
        <wl-edge-toolbar x="1" y="2" [isVisible]="true"><i>templated</i></wl-edge-toolbar>
      </ng-template>
      @if (outside()) {
        <wl-edge-toolbar [edgeId]="id()" [isVisible]="visible()" x="30" y="40" [alignX]="alignX()" [alignY]="alignY()"
          ><b>outside</b></wl-edge-toolbar
        >
      }
    </wire-loom>
  `,
})
class Page {
  protected readonly Link = Link;
  protected readonly nodes = nodes;
  readonly edges = signal<Edge[]>([link('e'), link('f', { zIndex: 2 })]);
  readonly outside = signal(false);
  readonly id = signal<string | undefined>('e');
  readonly visible = signal<boolean | undefined>(undefined);
  readonly alignX = signal<'left' | 'center' | 'right'>('center');
  readonly alignY = signal<'top' | 'center' | 'bottom'>('center');
}

async function page() {
  const rendered = await render(Page, providers);
  const { component, fixture, host } = rendered;
  const toolbars = () => [...host.querySelectorAll<HTMLElement>('.angular-flow__edge-toolbar')];
  const shown = () => toolbars().map((toolbar) => toolbar.getAttribute('data-id'));
  const set = async (change: () => void) => {
    change();
    await fixture.whenStable();
  };
  const update = (change: (edge: Edge) => Partial<Edge>) =>
    set(() => {
      component.edges.update((edges) => edges.map((edge) => ({ ...edge, ...change(edge) })));
    });
  const select = (...ids: string[]) => update((edge) => ({ selected: ids.includes(edge.id) }));
  const outside = () => toolbars().find((toolbar) => toolbar.textContent.trim() === 'outside');
  return { ...rendered, toolbars, shown, set, update, select, outside };
}

/** jsdom writes a transform its own way. */
const written = (transform: string) => {
  const { style } = document.createElement('div');
  style.transform = transform;
  return style.transform;
};

describe('<wl-edge-toolbar> in a custom edge, without edgeId', () => {
  it('is there while its edge is selected', async () => {
    const { shown, select } = await page();
    expect(shown()).toEqual([]);
    await select('e');
    expect(shown()).toEqual(['e']);
    await select('e', 'f');
    expect(shown()).toEqual(['e', 'f']);
    await select();
    expect(shown()).toEqual([]);
  });

  it('is there or not as isVisible says', async () => {
    const { shown, select, update } = await page();
    await update((edge) => ({ data: { ...edge.data, show: true } }));
    expect(shown()).toEqual(['e', 'f']);
    await select('e');
    await update((edge) => ({ data: { ...edge.data, show: false } }));
    expect(shown()).toEqual([]);
  });

  it('is in the edge label layer, with the context of its edge and its z-index, and goes with it', async () => {
    const { component, element, set, select, shown, toolbars } = await page();
    await select('f');
    const [toolbar] = toolbars();
    expect(toolbar?.parentElement).toBe(element('.angular-flow__edgelabel-renderer'));
    expect(toolbar?.textContent.trim()).toBe('f');
    expect([toolbar?.style.position, toolbar?.style.pointerEvents, toolbar?.style.transformOrigin]).toEqual([
      'absolute',
      'all',
      '0px 0px',
    ]);
    // Its own 2, one above the node it ends at, and 1000 for the selection.
    const svg = element('.angular-flow__edge[data-id="f"]').closest('svg');
    expect(toolbar?.style.zIndex).toBe(svg?.style.zIndex);
    expect(Number(toolbar?.style.zIndex)).toBeGreaterThan(1000);
    await set(() => {
      component.edges.update((edges) => edges.filter(({ id }) => id !== 'f'));
    });
    expect(shown()).toEqual([]);
  });

  it('works in the template of an edge type', async () => {
    const { shown, update } = await page();
    await update((edge) => (edge.id === 'e' ? { type: 'templated' } : {}));
    expect(shown()).toEqual(['e']);
  });
});

describe('<wl-edge-toolbar> with an edge id', () => {
  it('shows for the selected edge, or as isVisible says', async () => {
    const { component, set, select, outside } = await page();
    await set(() => {
      component.outside.set(true);
    });
    expect(outside()).toBeUndefined();
    await select('f');
    expect(outside()).toBeUndefined();
    await select('e');
    expect(outside()?.getAttribute('data-id')).toBe('e');
    await set(() => {
      component.visible.set(false);
    });
    expect(outside()).toBeUndefined();
    await select();
    await set(() => {
      component.visible.set(true);
    });
    expect(outside()?.getAttribute('data-id')).toBe('e');
  });

  it('has the transform of the kernel for the nine alignments and every zoom', async () => {
    const { component, fixture, set, outside } = await page();
    await set(() => {
      component.visible.set(true);
      component.outside.set(true);
    });
    const viewport = fixture.debugElement.children[0]?.injector.get(ViewportState);
    for (const zoom of [1, 2]) {
      await set(() => {
        void viewport?.setViewport({ x: 0, y: 0, zoom });
      });
      for (const alignX of ['left', 'center', 'right'] as const) {
        for (const alignY of ['top', 'center', 'bottom'] as const) {
          await set(() => {
            component.alignX.set(alignX);
            component.alignY.set(alignY);
          });
          expect(outside()?.style.transform).toBe(written(getEdgeToolbarTransform(30, 40, zoom, alignX, alignY)));
        }
      }
    }
  });

  it('is not there for an edge that does not exist, or without one around', async () => {
    const { component, set, outside } = await page();
    await set(() => {
      component.visible.set(true);
      component.outside.set(true);
    });
    for (const id of ['missing', '', undefined]) {
      await set(() => {
        component.id.set(id);
      });
      expect(outside()).toBeUndefined();
    }
  });
});

@Component({
  selector: 'app-root',
  imports: [EdgeToolbar, Wireloom],
  template: `<wire-loom [nodes]="nodes" [edges]="edges" [edgeTypes]="{ link: Link }">
    <wl-edge-toolbar edgeId="f" x="1" y="2" [isVisible]="true"><b>outside</b></wl-edge-toolbar>
  </wire-loom>`,
})
class ServerPage {
  protected readonly Link = Link;
  protected readonly nodes = nodes;
  readonly edges = [link('e', { data: { show: true } }), link('f')];
}

describe('<wl-edge-toolbar> of an edge whose nodes have no size', () => {
  @Component({
    selector: 'g[appRoad]',
    imports: [EdgeToolbar],
    hostDirectives: [{ directive: WlEdge, inputs: ['id', 'source', 'target'] }],
    template: `<wl-edge-toolbar [x]="edge.labelPosition().x" [y]="edge.labelPosition().y" [isVisible]="true"
      ><b>around</b></wl-edge-toolbar
    >`,
  })
  class Road {
    protected readonly edge = inject(WlEdge);
  }

  @Component({
    imports: [EdgeToolbar, Road, WlEdgeLayer, WlFlow, WlNode, WlPortalOutlet],
    template: `<div wlFlow>
      <svg wlEdgeLayer><g appRoad id="e" source="a" target="b"></g></svg>
      <div wlNode id="a" [position]="{ x: 0, y: 0 }" [handles]="handles"></div>
      <div wlNode id="b" [position]="{ x: 200, y: 200 }" [handles]="handles"></div>
      <wl-edge-toolbar edgeId="e" x="30" y="40" [isVisible]="true"><b>at a point</b></wl-edge-toolbar>
      <div wlPortalOutlet="edge-labels"></div>
    </div>`,
  })
  class Headless {
    protected readonly handles = testNode('any', 0, 0).handles;
  }

  it('is not there until the edge has a path, unless it was given a point by somebody else', async () => {
    const { host, fixture } = await render(Headless);
    const texts = () =>
      [...host.querySelectorAll('.angular-flow__edge-toolbar')].map((toolbar) => toolbar.textContent.trim());
    expect(texts()).toEqual(['at a point']);
    const dimensions = { width: 100, height: 40 };
    fixture.debugElement.children[0]?.injector.get(NodesState).setMeasurements([
      { id: 'a', dimensions },
      { id: 'b', dimensions },
    ]);
    await fixture.whenStable();
    expect(texts().sort()).toEqual(['around', 'at a point']);
  });
});

describe('<wl-edge-toolbar> on the server', () => {
  it('is in the HTML, in the edge label layer, with nothing of a browser touched', async () => {
    const html = await renderOnServer(ServerPage);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const toolbars = [...parsed.querySelectorAll('.angular-flow__edgelabel-renderer > .angular-flow__edge-toolbar')];
    expect(toolbars.map((toolbar) => [toolbar.getAttribute('data-id'), toolbar.textContent.trim()]).sort()).toEqual([
      ['e', 'e'],
      ['f', 'outside'],
    ]);
  });
});
