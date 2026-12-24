import { Component, computed, inject, signal, type Provider, type Type } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { provideWireloom, withEdgePaths } from '../config';
import {
  EdgeLayer,
  EdgesState,
  FlowEvents,
  NodesState,
  ViewportState,
  edgeFlags,
  type EdgeLayerView,
  type EdgeRenderer,
  type EdgeScene,
} from '../contracts';
import { WlFlow } from '../flow';
import { FlowProvider } from '../scope/flow-provider';
import { FakeViewportState, createFlowInjector, render, renderOnServer, testNode } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import { WlEdgeLayer, provideEdgeLayer } from './index';

/** Draws every edge without a `zIndex`, and writes down what it is told. */
class SpyLayer extends EdgeLayer {
  readonly log: string[] = [];
  scene: EdgeScene | undefined;
  view: EdgeLayerView | undefined;
  canvas: HTMLCanvasElement | undefined;
  works: 'yes' | 'no' | 'throws' = 'yes';

  override draws(edge: Edge): boolean {
    return edge.zIndex === undefined;
  }
  override create(canvas: HTMLCanvasElement): EdgeRenderer | null {
    this.canvas = canvas;
    if (this.works === 'throws') throw new Error('no context');
    if (this.works === 'no') return null;
    this.log.push('create');
    return {
      setScene: (scene) => {
        this.scene = scene;
        this.log.push(`scene ${(scene.first.length - 1).toString()}`);
      },
      update: (edges) => this.log.push(`update ${edges.join()}`),
      draw: (view) => {
        this.view = view;
        this.log.push('draw');
      },
      destroy: () => this.log.push('destroy'),
    };
  }
}

let state: { edges: EdgesState; nodes: NodesState; viewport: ViewportState; events: FlowEvents };

@Component({
  selector: 'svg[appLayer]',
  hostDirectives: [WlEdgeLayer],
  template: '@for (id of svg(); track id) {<svg:g [attr.id]="id" />}',
})
class Layer {
  private readonly layer = inject(WlEdgeLayer);
  private readonly edges = inject(EdgesState);
  protected readonly svg = computed(() => this.edges.ids().filter((id) => !this.layer.drawn().has(id)));
  constructor() {
    this.layer.offer(this.edges.ids);
    state = {
      edges: this.edges,
      nodes: inject(NodesState),
      viewport: inject(ViewportState),
      events: inject(FlowEvents),
    };
  }
}

const pageTemplate = `
  @if (shown()) {
    <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div wlFlow><svg appLayer></svg></div>
    </wl-flow-provider>
  }
`;

@Component({ selector: 'app-page', imports: [FlowProvider, Layer, WlFlow], template: pageTemplate })
class Page {
  readonly shown = signal(true);
  readonly nodes: Node[] = [testNode('a', 0, 0), testNode('b', 200, 100), testNode('c', 0, 300)];
  readonly edges: Edge[] = [
    { id: 'ab', source: 'a', target: 'b', type: 'straight', selected: true, interactionWidth: 8 },
    { id: 'top', source: 'a', target: 'b', zIndex: 5 },
    { id: 'bc', source: 'b', target: 'c', type: 'straight' },
  ];
}

const setup = async (layer: SpyLayer, providers: readonly Provider[] = [], type: Type<Page> = Page) => {
  const page = await render(type, [
    provideEdgeLayer(() => layer),
    { provide: FLOW_OVERRIDES, useValue: [{ provide: ViewportState, useClass: FakeViewportState }] },
    ...providers,
  ]);
  return { ...page, svg: () => [...page.host.querySelectorAll('g')].map(({ id }) => id).join() };
};

describe('the edge layer of a flow', () => {
  it('is SVG unless a renderer is provided', () => {
    const layer = createFlowInjector().get(EdgeLayer);
    expect(layer.draws({ id: 'e', source: 'a', target: 'b' })).toBe(false);
    expect(layer.create(document.createElement('canvas'))).toBeNull();
  });

  it('has no canvas with SVG', async () => {
    const { host } = await render(Page);
    expect(host.querySelectorAll('g')).toHaveLength(3);
    expect(host.querySelector('canvas')).toBeNull();
  });
});

describe('wlEdgeLayer with a renderer', () => {
  it('never makes the SVG of an edge it draws, also while a node is not measured', async () => {
    const made: string[] = [];
    const layer = new SpyLayer();
    const real = document.createElementNS.bind(document);
    vi.spyOn(document, 'createElementNS').mockImplementation((space: string | null, name: string) => {
      made.push(name);
      return real(space, name);
    });
    @Component({ selector: 'app-late', imports: [FlowProvider, Layer, WlFlow], template: pageTemplate })
    class Late extends Page {
      override readonly nodes = [testNode('a', 0, 0), { id: 'b', position: { x: 200, y: 100 }, data: {} }];
    }
    const { fixture, svg } = await setup(layer, [], Late);
    expect(svg()).toBe('top');
    expect(made.filter((name) => name === 'g')).toHaveLength(1);
    // Nobody knows yet where its edges end.
    expect(layer.scene && [...layer.scene.flags]).toEqual([edgeFlags.selected | edgeFlags.hidden, edgeFlags.hidden]);
    state.nodes.setMeasurements([
      {
        id: 'b',
        dimensions: { width: 100, height: 40 },
        handles: {
          source: [],
          target: [{ id: null, nodeId: 'b', type: 'target', position: 'top', x: 49, y: 0, width: 2, height: 2 }],
        },
      },
    ]);
    await fixture.whenStable();
    expect(layer.scene && [...layer.scene.flags]).toEqual([edgeFlags.selected, edgeFlags.hidden]);
    expect(layer.scene?.curves).toHaveLength(8);
    expect(made.filter((name) => name === 'g')).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it('draws the edges the layer takes on a canvas, and leaves the others to SVG', async () => {
    const layer = new SpyLayer();
    const { element, svg } = await setup(layer);
    expect(svg()).toBe('top');
    expect(layer.canvas).toBe(element('canvas'));
    expect(element('canvas').getAttribute('aria-hidden')).toBe('true');
    expect(layer.log.slice(0, 3)).toEqual(['create', 'scene 2', 'draw']);
    const { scene } = layer;
    expect(scene && [...scene.first]).toEqual([0, 1, 2]);
    expect(scene && [...scene.flags]).toEqual([edgeFlags.selected, 0]);
    expect(scene && [...scene.interaction]).toEqual([8, 20]);
    // A line from the bottom of a to the top of b, as a cubic curve.
    expect(scene && [...scene.curves.slice(0, 8)].map(Math.round)).toEqual([50, 40, 117, 60, 183, 80, 250, 100]);
    expect(layer.view).toEqual({ x: 0, y: 0, zoom: 1, width: 800, height: 600, dpr: 1 });
  });

  it('writes only the edges that differ, and starts over when edges come or go', async () => {
    const layer = new SpyLayer();
    const { fixture, svg } = await setup(layer);
    layer.log.length = 0;
    state.nodes.updateNode('c', { position: { x: 0, y: 400 } });
    await fixture.whenStable();
    expect(layer.log).toEqual(['update 1', 'draw']);
    expect(layer.scene?.curves[15]).toBe(400);
    layer.log.length = 0;
    state.edges.updateEdge('ab', { selected: false });
    await fixture.whenStable();
    expect(layer.log).toEqual(['update 0', 'draw']);
    expect(layer.scene?.flags[0]).toBe(0);
    // The edge as it is now, for its marker, its label and its style.
    expect(layer.scene?.edges.map((edge) => edge === state.edges.edge(edge.id))).toEqual([true, true]);
    expect(layer.scene?.edges[0]?.selected).toBe(false);
    layer.log.length = 0;
    state.edges.addEdges({ id: 'ca', source: 'c', target: 'a' });
    await fixture.whenStable();
    expect(layer.log.slice(0, 2)).toEqual(['scene 3', 'draw']);
    expect(svg()).toBe('top');
  });

  it('draws again when only the viewport moves, and undoes its transform', async () => {
    const layer = new SpyLayer();
    const { element, fixture } = await setup(layer);
    layer.log.length = 0;
    const asked = vi.spyOn(state.edges, 'endpoints');
    await state.viewport.setViewport({ x: 10, y: 20, zoom: 2 });
    await fixture.whenStable();
    expect(layer.log).toEqual(['draw']);
    // With thousands of edges, asking each of them for its place costs more than drawing them.
    expect(asked).not.toHaveBeenCalled();
    expect(layer.view).toMatchObject({ x: 10, y: 20, zoom: 2 });
    expect(element('canvas').style.transform).toBe('scale(0.5) translate(-10px, -20px)');
  });

  it('hides an edge whose nodes are not known', async () => {
    const layer = new SpyLayer();
    const { fixture } = await setup(layer);
    state.edges.addEdges({ id: 'broken', source: 'a', target: 'nobody' });
    await fixture.whenStable();
    expect(layer.scene?.flags[2]).toBe(edgeFlags.hidden);
    expect(layer.scene && [...layer.scene.first]).toEqual([0, 1, 2, 2]);
  });

  it('leaves a type to SVG whose path is not made of curves', async () => {
    const layer = new SpyLayer();
    const { fixture, svg } = await setup(layer, [
      provideWireloom(withEdgePaths({ arc: () => ['M0,0 A5,5 0 0 1 10,10', 0, 0, 0, 0] })),
    ]);
    state.edges.updateEdge('bc', { type: 'arc' });
    await fixture.whenStable();
    expect(svg()).toBe('top,bc');
    expect(layer.scene?.flags).toHaveLength(1);
  });

  it.each(['no', 'throws'] as const)('leaves every edge to SVG when the renderer cannot start (%s)', async (works) => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const layer = new SpyLayer();
    layer.works = works;
    const { fixture, host, svg } = await setup(layer);
    state.edges.updateEdge('ab', { selected: false });
    await fixture.whenStable();
    expect(svg()).toBe('ab,top,bc');
    expect(host.querySelector('canvas')).toBeNull();
    expect(warn.mock.calls.flat().join()).toMatch(works === 'throws' ? /edge layer failed.*no context/ : /^$/);
    warn.mockRestore();
  });

  it('puts the SVG back when the browser takes the context away', async () => {
    const layer = new SpyLayer();
    const { element, fixture, host, svg } = await setup(layer);
    element('canvas').dispatchEvent(new Event('webglcontextlost'));
    await fixture.whenStable();
    expect(svg()).toBe('ab,top,bc');
    expect(host.querySelector('canvas')).toBeNull();
    expect(layer.log.at(-1)).toBe('destroy');
  });

  it('ends the renderer with the flow', async () => {
    const layer = new SpyLayer();
    const { component, fixture } = await setup(layer);
    component.shown.set(false);
    await fixture.whenStable();
    expect(layer.log.at(-1)).toBe('destroy');
  });

  it('renders SVG on the server and never asks for a renderer', async () => {
    const layer = new SpyLayer();
    const html = await renderOnServer(Page, [provideEdgeLayer(() => layer)]);
    expect(html.match(/<g /g)).toHaveLength(3);
    expect(html).not.toContain('<canvas');
    expect(layer.log).toEqual([]);
  });
});
