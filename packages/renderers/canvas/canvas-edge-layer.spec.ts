import { Component, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  EdgeLayer,
  Wireloom,
  WlNodeType,
  provideEdgeLayer,
  type Edge,
  type EdgeRenderer,
  type Node,
} from '@wireloom/core';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { CanvasPage, node, openPage } from './canvas-page.test-d';
import { CanvasEdgeLayer } from './canvas-edge-layer';
import { fakeCanvas } from './fake-context.test-d';
import { provideCanvasEdgeLayer } from './public-api';

const line = (id: string, source: string, target: string, more: Partial<Edge> = {}): Edge => ({
  id,
  type: 'straight',
  source,
  target,
  ...more,
});
const graph = (page: CanvasPage) => {
  page.nodes.set([node('a', 0, 0), node('b', 200, 200), node('c', 400, 0)]);
  page.edges.set([line('ab', 'a', 'b'), line('bc', 'b', 'c')]);
};

/** `openPage` without a stylesheet to load, for another page. */
async function openOther<Page>(type: Type<Page>, providers: Provider[]) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(type);
  await fixture.whenStable();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

const svgIds = (root: ParentNode) =>
  [...root.querySelectorAll('.angular-flow__edge')].map((edge) => edge.getAttribute('data-id'));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('flows that share the layer', () => {
  @Component({
    selector: 'app-inner',
    imports: [Wireloom],
    template: `<wire-loom [nodes]="nodes" [edges]="edges" />`,
  })
  class Inner {
    readonly nodes: Node[] = [node('x', 0, 0), node('y', 0, 100)];
    // The id of an edge around it as well.
    readonly edges: Edge[] = [line('ab', 'x', 'y')];
  }

  @Component({
    imports: [Inner, Wireloom, WlNodeType],
    template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges"
        ><ng-template wlNodeType="flow"><app-inner /></ng-template></wire-loom
      ><app-inner />`,
  })
  class Outer {
    readonly nodes = signal<Node[]>([node('a', 0, 0), node('b', 200, 0), node('c', 200, 200, { type: 'flow' })]);
    readonly edges = signal<Edge[]>([line('ab', 'a', 'b', { className: 'mine' }), line('ba', 'b', 'a')]);
  }

  it('have a canvas and edges of their own, also one inside a node of another', async () => {
    fakeCanvas();
    const { root, fixture } = await openOther(Outer, provideCanvasEdgeLayer());
    await fixture.whenStable();
    expect(root.querySelectorAll('canvas')).toHaveLength(3);
    expect(svgIds(root)).toEqual(['ab']);
  });

  it('are connected once when the layer is provided for the application and for a component', async () => {
    const page = fakeCanvas();
    const { flow } = await openPage(graph, [provideCanvasEdgeLayer(), provideCanvasEdgeLayer()]);
    await flow.settle();
    expect(document.querySelectorAll('[aria-describedby$="-stop"]')).toHaveLength(1);
    expect(page.context.drawn.length).toBeGreaterThan(0);
  });

  it('leave an edge alone that is of none of them', () => {
    expect(new CanvasEdgeLayer({}).draws(line('ab', 'a', 'b'))).toBe(false);
    expect(new CanvasEdgeLayer({}).create(document.createElement('canvas'))).toBeNull();
  });
});

it('never makes the SVG of an edge that it draws', async () => {
  fakeCanvas();
  const made: (string | null)[] = [];
  const observer = new MutationObserver((records) => {
    for (const { addedNodes } of records) {
      for (const added of addedNodes) if (added instanceof Element) made.push(...svgIds(added));
    }
  });
  observer.observe(document, { childList: true, subtree: true });
  const { root, page, flow } = await openPage((view) => {
    graph(view);
    view.edges.update((edges) => [...edges, line('ac', 'a', 'c', { className: 'mine' })]);
  }, provideCanvasEdgeLayer());
  page.edges.update((edges) => [...edges, line('ca', 'c', 'a')]);
  await flow.settle();
  observer.disconnect();
  expect(root.querySelector('canvas')).not.toBeNull();
  expect([...new Set(made)]).toEqual(['ac']);
});

describe('without a canvas', () => {
  it('has every edge as SVG when the browser has no context', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockReturnValue();
    const { root, flow } = await openPage(graph, provideCanvasEdgeLayer({ levelOfDetail: { below: 2 } }));
    expect(svgIds(root)).toEqual(['ab', 'bc']);
    expect(root.querySelector<HTMLElement>('.angular-flow__node')?.style.visibility).not.toBe('hidden');
    expect(flow.runtime.commands.canExecute('canvas-edges.focus')()).toBe(false);
  });

  it('does nothing beside another layer', async () => {
    class Nothing extends EdgeLayer {
      override draws(): boolean {
        return false;
      }
      override create(): EdgeRenderer | null {
        return null;
      }
    }
    const { root, flow } = await openPage(graph, [
      provideCanvasEdgeLayer({ levelOfDetail: { below: 2 } }),
      provideEdgeLayer(() => new Nothing()),
    ]);
    expect(svgIds(root)).toEqual(['ab', 'bc']);
    expect(root.querySelector('[aria-describedby$="-stop"]')).toBeNull();
    expect(root.querySelector<HTMLElement>('.angular-flow__node')?.style.visibility).not.toBe('hidden');
    await flow.settle();
  });
});

it('goes to an edge when the application asks for it, and moves the viewport there', async () => {
  fakeCanvas();
  const { page, flow, root } = await openPage((view) => {
    graph(view);
    view.viewport.set({ x: 5000, y: 0, zoom: 1 });
  }, provideCanvasEdgeLayer());
  expect(flow.runtime.commands.execute('canvas-edges.focus', { to: 'last' })).toBe(true);
  await flow.settle();
  expect(document.activeElement).toBe(root.querySelector('[aria-label="Edge from b to c"]'));
  expect(page.viewport().x).not.toBe(5000);
});
