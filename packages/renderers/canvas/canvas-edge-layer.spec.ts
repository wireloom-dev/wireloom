import { Component, runInInjectionContext, signal, type Provider, type Type } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  EdgeLayer,
  Wireloom,
  WlNodeType,
  provideEdgeLayer,
  provideWireloom,
  withMessages,
  type Edge,
  type EdgeRenderer,
  type Node,
} from '@wireloom/core';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { CanvasPage, node, openPage } from './canvas-page.test-d';
import { CanvasEdgeLayer } from './canvas-edge-layer';
import { fakeCanvas } from './fake-context.test-d';
import { injectEdgeRenderer, provideCanvasEdgeLayer } from './public-api';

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

describe('edges that a selection raises', () => {
  const many = 101;
  /** So many edges at the node `a`, each to a node of its own. */
  const raising = (page: CanvasPage, count: number) => {
    const others = Array.from({ length: count }, (_, index) => node(String(index), index, 200));
    page.raises.set(true);
    page.nodes.set([node('a', 0, 0), node('b', 0, 100), node('c', 400, 0), ...others]);
    page.edges.set([...others.map(({ id }) => line(id, 'a', id)), line('bc', 'b', 'c')]);
  };
  const select = (page: CanvasPage, id: string) => {
    page.nodes.update((nodes) => nodes.map((one) => ({ ...one, selected: one.id === id })));
  };

  it.each([
    ['are SVG', many - 1, many - 1],
    ['stay on the canvas when there are more than anybody can follow', many, 0],
  ])('%s at a selected node', async (_, count, inSvg) => {
    fakeCanvas();
    const { page, flow, root } = await openPage((view) => {
      raising(view, count);
    }, provideCanvasEdgeLayer());
    expect(svgIds(root)).toEqual([]);
    select(page, 'a');
    await flow.settle();
    expect(svgIds(root)).toHaveLength(inSvg);
  });

  it('are SVG inside a group, however many there are and whether it is selected or not', async () => {
    fakeCanvas();
    const { page, flow, root } = await openPage((view) => {
      raising(view, many);
      view.nodes.update((nodes) => [
        node('group', 0, 0, { type: 'group', width: 300, height: 300 }),
        ...nodes.map((one) => ({ ...one, parentId: 'group' })),
      ]);
    }, provideCanvasEdgeLayer());
    expect(svgIds(root)).toHaveLength(many + 1);
    select(page, 'group');
    await flow.settle();
    expect(svgIds(root)).toHaveLength(many + 1);
  });

  it('are counted without asking all edges', async () => {
    fakeCanvas();
    const { page, flow } = await openPage((view) => {
      raising(view, 300);
    }, provideCanvasEdgeLayer());
    const asked = vi.spyOn(flow.runtime.edges, 'zIndex');
    select(page, 'c');
    await flow.settle();
    expect(new Set(asked.mock.calls.map(([id]) => id)).size).toBeLessThan(200);
  });
});

describe('the choice of a renderer', () => {
  const rendererIn = ({ debugElement }: ComponentFixture<unknown>) =>
    runInInjectionContext(debugElement.query(By.directive(Wireloom)).injector, injectEdgeRenderer);

  it('is changed while the flow runs, and an edge is never drawn twice', async () => {
    fakeCanvas();
    const { fixture, flow, root } = await openPage(graph, provideCanvasEdgeLayer({ levelOfDetail: { below: 2 } }));
    const { edges, edgeLayer, commands } = flow.runtime;
    const renderer = rendererIn(fixture);
    const focus = commands.canExecute('canvas-edges.focus');
    const isPicture = () => root.querySelector<HTMLElement>('.angular-flow__node')?.style.visibility === 'hidden';
    expect(edgeLayer.choiceOf?.(edges)).toEqual({ available: ['svg', 'canvas'], current: renderer });
    expect([renderer(), svgIds(root), focus()]).toEqual(['canvas', [], true]);
    const wasPicture = isPicture();

    renderer.set('svg');
    await flow.settle();
    expect([svgIds(root), focus(), isPicture()]).toEqual([['ab', 'bc'], false, false]);
    // For the export, which waits for the edges that are not on the canvas.
    expect(edges.list().some((edge) => edgeLayer.draws(edge))).toBe(false);

    renderer.set('canvas');
    await flow.settle();
    expect([svgIds(root), focus(), isPicture()]).toEqual([[], true, wasPicture]);
  });

  it('begins with SVG when the application says so, and makes no canvas for it', async () => {
    fakeCanvas();
    const { fixture, flow, root } = await openPage(graph, provideCanvasEdgeLayer({ renderer: 'svg' }));
    expect(svgIds(root)).toEqual(['ab', 'bc']);
    expect(root.querySelector('canvas')).toBeNull();
    rendererIn(fixture).set('canvas');
    await flow.settle();
    expect(svgIds(root)).toEqual([]);
    expect(root.querySelector('canvas')).not.toBeNull();
  });

  it('is there only with a renderer of this package', async () => {
    const { fixture } = await openPage(graph);
    expect(() => rendererIn(fixture)).toThrow('provideCanvasEdgeLayer');
  });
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

it('says what an edge is in the language of the application', async () => {
  fakeCanvas();
  const { flow, root } = await openPage(
    (view) => {
      graph(view);
      view.edges.set([
        line('ab', 'a', 'b'),
        line('bc', 'b', 'c', { ariaLabel: '' }),
        line('ca', 'c', 'a', { ariaLabel: 'Heimweg' }),
      ]);
    },
    [
      provideCanvasEdgeLayer(),
      provideWireloom(
        withMessages({
          'edge.ariaLabel': ({ id, source, target }) => `Kante ${id} von ${source} nach ${target}`,
          'edge.ariaRoleDescription': 'Kante',
        }),
      ),
    ],
  );
  const names = [];
  for (const goal of [{ to: 'first' }, { to: 'next', from: 'ab' }, { to: 'last' }] as const) {
    expect(flow.runtime.commands.execute('canvas-edges.focus', goal)).toBe(true);
    await flow.settle();
    const edge = document.activeElement;
    expect(root.contains(edge)).toBe(true);
    names.push([edge?.getAttribute('aria-label'), edge?.getAttribute('aria-roledescription')]);
  }
  expect(names).toEqual([
    ['Kante ab von a nach b', 'Kante'],
    ['Kante bc von b nach c', 'Kante'],
    ['Heimweg', 'Kante'],
  ]);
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
