// Edges in a real browser: what the pointer hits, what the browser measures and what hydration keeps.
import { APP_ID, Component, ViewEncapsulation, inject, input, type Provider } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { edgePaths, type Edge } from '@wireloom/kernel';
import {
  EdgeLayer,
  FLOW_OVERRIDES,
  FlowMeasurer,
  NodesState,
  ViewportState,
  injectEdgeContext,
  injectFlowEvent,
  provideEdgeLayer,
  provideWireloom,
  withEdgePaths,
  type EdgeRenderer as LayerRenderer,
} from '@wireloom/primitives';
import { cdp } from 'vitest/browser';
import {
  FakeViewportState,
  RenderCounter,
  chainEdges,
  fake,
  gridNodes,
  render,
  testNode,
} from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { EdgeLabel, EdgeLabelRenderer } from '../portals';
import { BaseEdge, WlEdgeType } from './index';

/**
 * Nodes that are not measured, so that they keep the handles of their data. The edges are what is tested here,
 * and they start and end at the same points whatever a node looks like.
 */
const nothing = () => undefined;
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

/** The stylesheets in the order an application loads them. */
@Component({
  selector: 'app-styles',
  template: '',
  styleUrls: ['../../../../primitives/styles/primitives.css', '../../../styles/style.css'],
  encapsulation: ViewEncapsulation.None,
})
class Styles {}

/** Presses and releases the mouse of the browser at a point of the viewport of an element. */
async function click(element: Element, x: number, y: number): Promise<void> {
  const { left, top } = element.getBoundingClientRect();
  let place = { x: left + x, y: top + y };
  let frame = element.ownerDocument.defaultView?.frameElement as HTMLElement | null | undefined;
  while (frame) {
    const rect = frame.getBoundingClientRect();
    const scale = rect.width / frame.offsetWidth;
    place = {
      x: rect.left + (frame.clientLeft + place.x) * scale,
      y: rect.top + (frame.clientTop + place.y) * scale,
    };
    frame = frame.ownerDocument.defaultView?.frameElement as HTMLElement | null | undefined;
  }
  const protocol = cdp() as unknown as { send(method: string, params: object): Promise<unknown> };
  const send = (type: string, more: object) => protocol.send('Input.dispatchMouseEvent', { type, ...place, ...more });
  await send('mouseMoved', {});
  await send('mousePressed', { button: 'left', buttons: 1, clickCount: 1 });
  await send('mouseReleased', { button: 'left', buttons: 0, clickCount: 1 });
}

describe('the pointer', () => {
  const log: string[] = [];

  @Component({ selector: 'app-child', template: '' })
  class Child {
    constructor() {
      injectFlowEvent('edgeClick', ({ event, edge }) => log.push(`child ${event.type} ${edge.id}`));
    }
  }
  @Component({
    imports: [Child, Styles, Wireloom],
    template: `
      <app-styles />
      <div style="width: 600px; height: 400px">
        <wire-loom
          [nodes]="nodes"
          [edges]="edges"
          (edgeClick)="log.push('click ' + $event.edge.id)"
          (edgeMouseEnter)="log.push('enter ' + $event.edge.id)"
          (edgeMouseLeave)="log.push('leave ' + $event.edge.id)"
        >
          <app-child />
        </wire-loom>
      </div>
    `,
  })
  class Page {
    protected readonly log = log;
    protected readonly nodes = [
      testNode('a', 0, 0),
      testNode('b', 0, 300),
      testNode('c', 200, 0),
      testNode('d', 200, 300),
    ];
    // Both are vertical lines, at x = 50 and x = 250.
    protected readonly edges: Edge[] = [
      { id: 'wide', source: 'a', target: 'b', type: 'straight', interactionWidth: 40 },
      { id: 'thin', source: 'c', target: 'd', type: 'straight', interactionWidth: 0 },
    ];
  }

  it('is on an edge within its interaction width and nowhere else', async () => {
    const { element } = await render(Page, [{ provide: FLOW_OVERRIDES, useValue: [unmeasured] }]);
    const flow = element('wire-loom');
    await click(flow, 50 + 18, 150);
    expect(log.splice(0)).toEqual(expect.arrayContaining(['enter wide', 'click wide', 'child click wide']));
    await click(flow, 50 + 23, 150);
    expect(log.splice(0)).toEqual(['leave wide']);
    await click(flow, 250 + 5, 150);
    expect(log.splice(0)).toEqual([]);
    await click(flow, 250, 150);
    expect(log.splice(0)).toEqual(expect.arrayContaining(['click thin']));
  });
});

describe('a label', () => {
  @Component({
    imports: [Styles, Wireloom],
    template: `<app-styles />
      <div style="width: 600px; height: 400px"><wire-loom [nodes]="nodes" [edges]="edges" /></div>`,
  })
  class Page {
    protected readonly nodes = [testNode('a', 0, 0), testNode('b', 200, 200)];
    protected readonly edges: Edge[] = [
      { id: 'e', source: 'a', target: 'b', label: 'a label', labelBgPadding: [8, 4], labelStyle: { fontSize: 20 } },
    ];
  }

  it('is measured and centred on the edge', async () => {
    const { element } = await render(Page, [{ provide: FLOW_OVERRIDES, useValue: [unmeasured] }]);
    const [flow, text, box, path] = [
      'wire-loom',
      '.angular-flow__edge-text',
      '.angular-flow__edge-textbg',
      '.angular-flow__edge-path',
    ].map((selector) => element(selector).getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect, DOMRect];
    expect(element('.angular-flow__edge-textwrapper').getAttribute('visibility')).toBe('visible');
    expect(text.width).toBeGreaterThan(30);
    expect(box.width).toBeCloseTo(text.width + 16, 0);
    expect(box.left + box.width / 2).toBeCloseTo(path.left + path.width / 2, 0);
    expect(box.top + box.height / 2).toBeCloseTo(path.top + path.height / 2, 0);
    expect(flow.width).toBe(600);
  });
});

describe('ten thousand nodes', () => {
  const renders = new RenderCounter();
  let nodes: NodesState;

  @Component({ selector: 'g[appCounted]', template: '{{ edge.targetX() }}{{ renders.count(edge.id()) }}' })
  class Counted {
    protected readonly renders = renders;
    protected readonly edge = injectEdgeContext();
  }
  @Component({ selector: 'app-probe', template: '' })
  class Probe {
    constructor() {
      nodes = inject(NodesState);
    }
  }
  @Component({
    imports: [Probe, Wireloom],
    template: '<wire-loom [nodes]="nodes" [edges]="edges" [edgeTypes]="types"><app-probe /></wire-loom>',
  })
  class Page {
    protected readonly types = { counted: Counted };
    protected readonly nodes = gridNodes(10_000);
    protected readonly edges = chainEdges(this.nodes).map((edge, i) => (i % 2 ? edge : { ...edge, type: 'counted' }));
  }

  it('run only the edges of the one that moves', { timeout: 60_000 }, async () => {
    // Measurements would arrive while the changes are counted.
    const { fixture, element } = await render(Page, [{ provide: FLOW_OVERRIDES, useValue: [unmeasured] }]);
    const changed: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changed.push(...records));
    observer.observe(element('.angular-flow__edges'), { attributes: true, childList: true, subtree: true });
    renders.take();
    nodes.updateNode('n5001', { position: { x: 3, y: 4 } });
    await fixture.whenStable();
    changed.push(...observer.takeRecords());
    observer.disconnect();
    expect(renders.take()).toEqual({ e5000: 1 });
    const touched = changed.map(({ target }) => (target as Element).closest('[data-id]')?.getAttribute('data-id'));
    expect(new Set(touched)).toEqual(new Set(['e5001']));
  });
});

describe('hydration', () => {
  @Component({
    selector: 'g[appCustom]',
    imports: [BaseEdge, EdgeLabel, EdgeLabelRenderer],
    template: `<svg:g
        wlBaseEdge
        path="M0,0 L10,10"
        label="inside"
        [labelX]="5"
        [labelY]="5"
        [markerEnd]="markerEnd()"
      />
      <wl-edge-label>label {{ edge.id() }}</wl-edge-label>
      <wl-edge-label-renderer
        ><b>html {{ edge.id() }}</b></wl-edge-label-renderer
      >`,
  })
  class Custom {
    readonly markerEnd = input<string>();
    protected readonly edge = injectEdgeContext();
  }
  @Component({
    selector: 'app-root',
    imports: [Styles, WlEdgeType, Wireloom],
    template: `
      <app-styles />
      <wire-loom id="flow" style="width: 600px; height: 400px" [nodes]="nodes" [edges]="edges" [edgeTypes]="types">
        <ng-template wlEdgeType="link" let-edge><svg:path [attr.d]="'M0,0 L' + edge.targetX + ',9'" /></ng-template>
      </wire-loom>
    `,
  })
  class Page {
    protected readonly types = { custom: Custom };
    protected readonly nodes = [testNode('a', 0, 0), testNode('b', 200, 100)];
    protected readonly edges: Edge[] = [
      { id: 'plain', source: 'a', target: 'b', label: 'text', markerEnd: { type: 'arrowclosed' } },
      { id: 'hidden', source: 'a', target: 'b', hidden: true },
      { id: 'custom', source: 'a', target: 'b', type: 'custom', markerEnd: { type: 'arrow' }, zIndex: 3 },
      { id: 'link', source: 'a', target: 'b', type: 'link', domAttributes: { 'data-x': 'y' } },
      { id: 'hook', source: 'b', target: 'a', type: 'hook', style: { strokeWidth: 3 } },
    ];
  }
  class Layer extends EdgeLayer {
    override draws({ id }: Edge): boolean {
      return id === 'hook';
    }
    override create(): LayerRenderer {
      return { setScene: nothing, update: nothing, draw: nothing, destroy: nothing };
    }
  }
  const paths = provideWireloom(withEdgePaths({ hook: () => ['M1,1 L2,2', 0, 0, 0, 0] }));

  /** Renders the page on the server, puts the HTML into this document and starts it there. */
  async function hydrate(appId: string, providers: readonly Provider[] = [], overrides: readonly Provider[] = []) {
    const all = [
      provideClientHydration(),
      { provide: APP_ID, useValue: appId },
      paths,
      { provide: FLOW_OVERRIDES, useValue: [unmeasured, ...overrides] },
      ...providers,
    ];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...all] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('.angular-flow__edges, .angular-flow__edges *')];
    const server = elements();
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(document.body, { childList: true, subtree: true });
    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers: all });
    await app.whenStable();
    changes.push(...observer.takeRecords());
    observer.disconnect();
    for (const spy of reported) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
    const isElement = (node: Node) => node.nodeType === 1;
    const moved = changes.flatMap(({ addedNodes, removedNodes }) => [...addedNodes, ...removedNodes]);
    return { app, server, elements, moved: moved.filter(isElement) as Element[] };
  }

  it('keeps every element of every kind of edge', async () => {
    const { app, server, elements, moved } = await hydrate('edges');
    const ids = [...document.querySelectorAll('.angular-flow__edge')].map((edge) => edge.getAttribute('data-id'));
    expect(ids).toEqual(['plain', 'custom', 'link', 'hook']);
    const line = document.querySelector('[data-id="plain"] .angular-flow__edge-path');
    const ends = { sourceX: 50, sourceY: 40, targetX: 250, targetY: 100 };
    expect(line?.getAttribute('d')).toBe(edgePaths.default(ends)[0]);
    const now = elements();
    expect(now.length).toBe(server.length);
    expect(now.filter((element, index) => element !== server[index])).toEqual([]);
    expect(moved).toEqual([]);
    expect(document.querySelector('[ngh]')).toBeNull();
    for (const inside of document.querySelectorAll('.angular-flow__edges svg *'))
      if (!inside.localName.startsWith('wl-edge-label')) {
        expect(inside.namespaceURI).toBe('http://www.w3.org/2000/svg');
      }
    app.destroy();
  });

  it('is done before a renderer takes edges over', async () => {
    const { app, server, moved } = await hydrate(
      'edges-with-layer',
      [provideEdgeLayer(() => new Layer())],
      [{ provide: ViewportState, useClass: FakeViewportState }],
    );
    expect(server.filter((element) => element.matches('.angular-flow__edge'))).toHaveLength(4);
    // One canvas came and the svg of one edge went. Everything else is what the server sent.
    expect(moved.map(({ localName }) => localName).sort()).toEqual(['canvas', 'svg']);
    expect(moved.find(({ localName }) => localName === 'svg')?.querySelector('[data-id="hook"]')).not.toBeNull();
    expect(document.querySelector('.angular-flow__edges')?.nextElementSibling?.localName).toBe('canvas');
    app.destroy();
  });
});
