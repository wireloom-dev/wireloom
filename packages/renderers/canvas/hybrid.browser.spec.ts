import { ApplicationRef, Component, ViewEncapsulation, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { MarkerType, WlEdgeType, Wireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { page as browser, userEvent } from 'vitest/browser';
import { node, nodeSize, openPage, type CanvasPage } from './canvas-page.test-d';
import { provideCanvasEdgeLayer } from './public-api';

/** The look of the page. A file that is no spec may not have styles. */
@Component({
  selector: 'app-look',
  template: '',
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Look {}

const nodes = [node('a', 20, 20), node('b', 400, 20), node('c', 20, 200), node('d', 400, 200)];
const plain: Edge = { id: 'ab', type: 'straight', source: 'a', target: 'b' };
const other: Edge = { id: 'cd', type: 'straight', source: 'c', target: 'd' };

/** The colour of the canvas at a point of the flow, or `''` where nothing is drawn. */
function ink(canvas: HTMLCanvasElement | null, x: number, y: number): string {
  if (!canvas) return 'no canvas';
  const density = canvas.width / 600;
  // A line may cover two halves of a pixel.
  const { data } = canvas.getContext('2d')?.getImageData(x * density, (y - 1) * density, 1, 3 * density) ?? {};
  let best: number[] = [];
  for (let at = 0; data && at < data.length; at += 4) {
    if ((data[at + 3] ?? 0) > (best[3] ?? 0)) best = [...data.subarray(at, at + 4)];
  }
  return best.slice(0, 3).join();
}

async function open(prepare: (page: CanvasPage) => void, providers: Provider[] = provideCanvasEdgeLayer()) {
  await browser.viewport(640, 440);
  const opened = await openPage(
    (page) => {
      page.nodes.set(nodes);
      prepare(page);
    },
    providers,
    Look,
  );
  return { ...opened, settle: () => opened.fixture.whenStable() };
}

describe('both at once', () => {
  @Component({
    selector: 'app-hybrid',
    imports: [WlEdgeType, Wireloom],
    template: `<wire-loom
      style="position: fixed; top: 0; left: 0; width: 600px; height: 400px"
      [elevateEdgesOnSelect]="false"
      [(nodes)]="nodes"
      [(edges)]="edges"
      ><ng-template wlEdgeType="own" [wlEdgeTypeOf]="edges()"
        ><svg:path class="own" d="M120,220L400,220" stroke="red" /></ng-template
    ></wire-loom>`,
    styleUrl: '../../core/styles/style.css',
    encapsulation: ViewEncapsulation.None,
  })
  class Hybrid {
    readonly nodes = signal<Node[]>(nodes);
    readonly edges = signal<Edge[]>([plain, { ...other, type: 'own' }]);
  }

  it('leaves an edge with a template in SVG, and both can be selected', async () => {
    await browser.viewport(640, 440);
    TestBed.configureTestingModule({
      providers: [
        provideWireloomTesting({ nodeSize, containerSize: { width: 600, height: 400 } }),
        provideCanvasEdgeLayer(),
      ],
    });
    const fixture = TestBed.createComponent(Hybrid);
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    const root = fixture.nativeElement as HTMLElement;
    const pane = root.querySelector('.angular-flow__pane');
    expect(root.querySelectorAll('.angular-flow__edge')).toHaveLength(1);
    expect(root.querySelector('.own')).not.toBeNull();
    expect(ink(root.querySelector('canvas'), 250, 40)).not.toBe('');
    expect(ink(root.querySelector('canvas'), 250, 220)).toBe('');

    const { edges } = fixture.componentInstance;
    const selected = () => edges().flatMap(({ id, selected: is }) => (is ? [id] : []));
    if (!pane) throw new Error('No pane.');
    await userEvent.click(pane, { position: { x: 250, y: 40 }, force: true });
    await fixture.whenStable();
    expect(selected()).toEqual(['ab']);
    await userEvent.click(pane, { position: { x: 250, y: 220 }, force: true });
    await fixture.whenStable();
    expect(selected()).toEqual(['cd']);
  });

  it.each<[string, Partial<Edge>]>([
    ['a class', { className: 'mine' }],
    ['a style the canvas has no word for', { style: { filter: 'blur(1px)' } }],
    ['a marker of the application', { markerEnd: 'my-marker' }],
    ['an own stacking order', { zIndex: 5 }],
  ])('leaves an edge with %s in SVG', async (_, look) => {
    const { svgIds, page, settle } = await open((view) => {
      view.edges.set([plain, { ...other, ...look }]);
    });
    expect(svgIds()).toEqual(['cd']);
    page.edges.set([plain, other]);
    await settle();
    expect(svgIds()).toEqual([]);
  });

  it('leaves the edges inside a group in SVG, unless the application orders them itself', async () => {
    const { page, svgIds, settle } = await open((view) => {
      view.nodes.set([
        { id: 'group', type: 'group', position: { x: 0, y: 0 }, width: 600, height: 300, data: {} },
        ...nodes.map((one) => (one.id === 'a' || one.id === 'b' ? { ...one, parentId: 'group' } : one)),
      ]);
      view.edges.set([plain, other]);
    });
    expect(svgIds()).toEqual(['ab']);
    page.order.set('manual');
    await settle();
    expect(svgIds()).toEqual([]);
  });

  it('keeps hundreds of raised edges on the canvas', async () => {
    const { page, svgIds, settle } = await open((view) => {
      view.raises.set(true);
      view.edges.set(Array.from({ length: 150 }, (_, index) => ({ ...plain, id: String(index) })));
    });
    const select = async (count: number) => {
      page.edges.update((edges) => edges.map((edge, index) => ({ ...edge, selected: index < count })));
      await settle();
    };
    await select(100);
    expect(svgIds()).toHaveLength(100);
    await select(101);
    expect(svgIds()).toEqual([]);
  });

  it('has no canvas for a flow without an edge for it', async () => {
    const { canvas } = await open((view) => {
      view.edges.set([{ ...plain, className: 'mine' }]);
    });
    expect(canvas()).toBeNull();
  });
});

describe('the theme', () => {
  it('is followed when the scheme or a variable changes', async () => {
    const { page, canvas, root, flow } = await open((view) => {
      // Wide enough to cover a pixel.
      view.edges.set([{ ...plain, style: { strokeWidth: 4 } }]);
    });
    // The clock of the tests stands still between two frames.
    const colour = async () => {
      await flow.advance(16);
      return ink(canvas(), 250, 40);
    };
    expect(await colour()).toBe('177,177,183');
    page.scheme.set('dark');
    await expect.poll(colour).toBe('62,62,62');
    root.querySelector<HTMLElement>('wire-loom')?.style.setProperty('--xy-edge-stroke', 'rgb(200, 0, 0)');
    await expect.poll(colour).toBe('200,0,0');
  });
});

describe('an end of an edge', () => {
  it('can be moved to another node', async () => {
    const { page, flow, root, settle, canvas } = await open((view) => {
      view.edges.set([plain]);
      view.reconnectable.set(true);
      view.raises.set(true);
    });
    const pane = root.querySelector('.angular-flow__pane');
    if (!pane) throw new Error('No pane.');
    await userEvent.hover(pane, { position: { x: 250, y: 40 }, force: true });
    await settle();
    const target = root.querySelectorAll('svg circle[wlReconnectAnchor]')[1];
    expect(target).toBeDefined();
    const log: string[] = [];
    flow.runtime.events.on('reconnect', ({ newConnection }) => log.push(`to ${newConnection.target}`));
    flow.runtime.events.on('reconnectEnd', ({ edge }) => log.push(`end ${edge.id}`));
    const pointer = (type: string, x: number, y: number) => {
      (type === 'pointerdown' ? target : document.elementFromPoint(x, y))?.dispatchEvent(
        new PointerEvent(type, {
          clientX: x,
          clientY: y,
          buttons: type === 'pointerup' ? 0 : 1,
          isPrimary: true,
          pointerId: 1,
          pointerType: 'mouse',
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
    };
    pointer('pointerdown', 450, 10);
    pointer('pointermove', 460, 120);
    // The connection line stands for it.
    await flow.advance(16);
    expect(ink(canvas(), 250, 40)).toBe('');
    pointer('pointermove', 450, 200);
    await flow.advance(16);
    pointer('pointerup', 450, 200);
    await settle();
    expect(log).toEqual(['to d', 'end ab']);
    expect(page.edges().map(({ source, target: to }) => [source, to])).toEqual([['a', 'd']]);
    await flow.advance(16);
    expect(ink(canvas(), 260, 130)).not.toBe('');
  });
});

describe('the level of detail', () => {
  const far = { x: 0, y: 0, zoom: 0.2 };

  it('is off by itself', async () => {
    const { find } = await open((view) => {
      view.edges.set([plain]);
      view.viewport.set(far);
    });
    expect(getComputedStyle(find('.angular-flow__node') ?? document.body).visibility).toBe('visible');
  });

  it('draws nodes as pictures below the zoom, and gives them their elements back above it', async () => {
    const { page, root, canvas, settle, flow } = await open(
      (view) => {
        view.edges.set([plain]);
        view.nodes.update((all) => all.map((one) => (one.id === 'c' ? { ...one, selected: true } : one)));
      },
      provideCanvasEdgeLayer({ levelOfDetail: { below: 0.5 } }),
    );
    const visible = () =>
      [...root.querySelectorAll<HTMLElement>('.angular-flow__node')]
        .filter((element) => element.checkVisibility({ visibilityProperty: true }))
        .map((element) => element.getAttribute('data-id'));
    expect(visible()).toEqual(['a', 'b', 'c', 'd']);
    const middleOfB = () => ink(canvas(), 90, 8);
    expect(middleOfB()).toBe('');
    page.viewport.set(far);
    await settle();
    // What is selected keeps its element. The others are pictures in the same pass, without a frame between.
    expect(visible()).toEqual(['c']);
    expect(root.querySelectorAll('.angular-flow__node')).toHaveLength(1);
    expect(middleOfB()).toBe('255,255,255');
    page.viewport.set({ ...far, zoom: 0.5 });
    await settle();
    expect(ink(canvas(), 207, 14)).toBe('255,255,255');
    await flow.advance(16);
    expect(visible()).toEqual(['a', 'b', 'c', 'd']);
    expect(ink(canvas(), 207, 14)).toBe('');
  });
});

describe('server rendering', () => {
  @Component({
    selector: 'app-root',
    imports: [Wireloom],
    template: `<wire-loom
      style="position: fixed; top: 0; left: 0; width: 600px; height: 400px"
      [(nodes)]="nodes"
      [(edges)]="edges"
    />`,
    styleUrl: '../../core/styles/style.css',
    encapsulation: ViewEncapsulation.None,
  })
  class App {
    readonly nodes = signal<Node[]>(
      nodes.map((one) => ({
        ...one,
        ...nodeSize,
        handles: [
          { type: 'target', position: 'left', x: 0, y: 20, width: 1, height: 1 },
          { type: 'source', position: 'right', x: 100, y: 20, width: 1, height: 1 },
        ],
      })),
    );
    readonly edges = signal<Edge[]>([{ ...plain, label: 'text', markerEnd: { type: MarkerType.ArrowClosed } }, other]);
  }

  it('sends SVG, and the canvas takes over after the hydration', async () => {
    const providers = [provideClientHydration(), provideCanvasEdgeLayer({ levelOfDetail: { below: 0.5 } })];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const lines = [...parsed.querySelectorAll('.angular-flow__edge-path')].map((path) => path.getAttribute('d'));
    expect(lines).toHaveLength(2);
    expect(parsed.querySelector('canvas')).toBeNull();
    expect(parsed.querySelector('[aria-describedby$="-stop"]')).toBeNull();
    document.body.replaceChildren(...[...parsed.body.childNodes].map((child) => document.importNode(child, true)));
    const element = document.querySelector('.angular-flow__node');

    const problems = vi.spyOn(console, 'error');
    // At no time the page has neither: SVG goes in the frame in which the canvas is drawn.
    const gaps: string[] = [];
    let watching = true;
    const watch = () => {
      const svg = document.querySelectorAll('.angular-flow__edge').length;
      const canvas = document.querySelector('canvas');
      if (svg < 2 && ink(canvas, 250, 220) === '') gaps.push(String(svg));
      if (watching) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    const app = await bootstrapApplication(App, { providers });
    await app.injector.get(ApplicationRef).whenStable();
    await expect.poll(() => document.querySelectorAll('.angular-flow__edge')).toHaveLength(0);
    watching = false;
    expect(gaps).toEqual([]);
    // The stroke of the theme, #b1b1b7. Firefox is one off, because a canvas keeps its colours multiplied by the opacity.
    const [red = 0, green = 0, blue = 0] = ink(document.querySelector('canvas'), 250, 220).split(',').map(Number);
    expect([red - 177, green - 177, blue - 183].every((difference) => Math.abs(difference) <= 1)).toBe(true);
    expect(document.querySelector('.angular-flow__node')).toBe(element);
    expect(problems).not.toHaveBeenCalled();
    app.destroy();
    problems.mockRestore();
    document.body.replaceChildren();
  });
});
