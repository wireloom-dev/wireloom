import { ApplicationRef, Component, ViewEncapsulation, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import {
  EdgeLayer,
  MarkerType,
  Wireloom,
  provideEdgeLayer,
  type Edge,
  type EdgeRenderer,
  type Node,
} from '@wireloom/core';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { page as browser, userEvent } from 'vitest/browser';
import { provideWebglEdgeLayer } from './public-api';
import {
  contextOf,
  countDraws,
  hasInk,
  node,
  nodeSize,
  openPage,
  pictureOf,
  webglCanvas,
  type CanvasPage,
} from './webgl-page.test-d';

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
/** Where the two are. */
const onPlain = [250, 40] as const;
const onOther = [250, 220] as const;

async function open(prepare: (page: CanvasPage) => void, options = {}) {
  await browser.viewport(640, 440);
  const opened = await openPage(
    (page) => {
      page.nodes.set(nodes);
      page.edges.set([plain, other]);
      prepare(page);
    },
    provideWebglEdgeLayer(options),
    Look,
  );
  return {
    ...opened,
    settle: () => opened.fixture.whenStable(),
    isThere: (at: readonly [number, number]) => hasInk(opened.root, ...at),
  };
}
const asItIs = () => undefined;

/** Whether the graphics card draws now, and not the canvas. */
const isWebgl = (root: ParentNode) => webglCanvas(root).style.visibility === '';

/** Fails the test for an error in the console. */
const problems = () => vi.spyOn(console, 'error');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('incremental updates', () => {
  /** Always the same numbers, so that a failure can be repeated. */
  const dice = (seed: number) => {
    let state = seed;
    return (sides: number): number => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((state / 2_147_483_648) * sides);
    };
  };
  const types = ['default', 'straight', 'step', 'smoothstep', 'simplebezier'];
  const markers: Partial<Edge>[] = [
    { markerStart: '', markerEnd: '' },
    { markerStart: '', markerEnd: { type: MarkerType.Arrow } },
    { markerStart: { type: MarkerType.ArrowClosed, color: '#08c' }, markerEnd: { type: MarkerType.ArrowClosed } },
  ];
  const looks: Partial<Edge>[] = [
    { style: { stroke: 'teal', strokeWidth: 3 } },
    { style: { strokeDasharray: '6 3 1' } },
    { selected: true },
    { selected: false },
    { hidden: true },
    { hidden: false },
    { label: 'text' },
    { animated: true },
    { style: {} },
  ];

  it.each([1, 2, 3, 4])('leave the same picture as a new flow, series %d', async (seed) => {
    const roll = dice(seed);
    const ids = Array.from({ length: 8 }, (_, index) => String(index));
    const anyEdge = (id: string): Edge => ({
      id,
      type: types[roll(types.length)] ?? '',
      source: ids[roll(4)] ?? '',
      target: ids[4 + roll(4)] ?? '',
    });
    const draws = countDraws();
    const first = await open((page) => {
      page.nodes.set(ids.map((id) => node(id, roll(480), roll(340))));
      page.edges.set(Array.from({ length: 12 }, (_, index) => anyEdge(`e${String(index)}`)));
    });
    const { page, settle, flow } = first;
    for (let step = 0; step < 60; step++) {
      const at = roll(page.edges().length);
      const change = (more: Partial<Edge>) => {
        page.edges.update((edges) => edges.map((edge, index) => (index === at ? { ...edge, ...more } : edge)));
      };
      const what = roll(8);
      if (what < 3) {
        const id = String(roll(8));
        const position = { x: roll(480), y: roll(340) };
        page.nodes.update((all) => all.map((one) => (one.id === id ? { ...one, position } : one)));
      } else if (what === 3) change(markers[roll(3)] ?? {});
      else if (what === 4) change({ type: types[roll(types.length)] });
      else if (what === 5 && step % 3 === 0) page.edges.update((edges) => edges.filter((_, index) => index !== at));
      else if (what === 6 && step % 3 === 0) page.edges.update((edges) => [...edges, anyEdge(`n${String(step)}`)]);
      else change(looks[roll(looks.length)] ?? {});
      await settle();
    }
    await flow.advance(0);
    expect(draws.count).toBeGreaterThan(60);
    const actual = pictureOf(first.root);
    const state = { nodes: page.nodes(), edges: page.edges(), viewport: page.viewport() };
    const second = await open((again) => {
      again.nodes.set(state.nodes);
      again.edges.set(state.edges);
      again.viewport.set(state.viewport);
    });
    const expected = pictureOf(second.root);
    expect(expected.data.some((value) => value > 0)).toBe(true);
    expect(actual.data.every((value, index) => value === expected.data[index])).toBe(true);
  });

  it('move an edge without writing the others again', async () => {
    const { page, settle, root } = await open(asItIs);
    const whole = vi.spyOn(WebGL2RenderingContext.prototype, 'bufferData');
    const parts = vi.spyOn(WebGL2RenderingContext.prototype, 'bufferSubData');
    page.nodes.update((all) => all.map((one) => (one.id === 'a' ? { ...one, position: { x: 20, y: 60 } } : one)));
    await settle();
    expect(whole).not.toHaveBeenCalled();
    // One line, of eight numbers.
    expect(parts.mock.calls.map((call) => call.at(-1))).toEqual([8]);
    expect(hasInk(root, 260, 60)).toBe(true);
  });
});

describe('a lost context', () => {
  it('is no gap: the canvas draws the edges until it is back', async () => {
    const errors = problems();
    const { root, isThere, page, settle, svgIds } = await open((view) => {
      view.edges.update(([first = plain, ...rest]) => [{ ...first, label: 'text' }, ...rest]);
    });
    expect([isWebgl(root), isThere(onPlain)]).toEqual([true, true]);
    const context = contextOf(root);
    await context.lose();
    expect([isWebgl(root), isThere(onPlain), isThere(onOther)]).toEqual([false, true, true]);
    // Changes go on, and what was not to be seen on the canvas before is.
    page.nodes.update((all) => all.map((one) => (one.id === 'a' ? { ...one, position: { x: 20, y: 60 } } : one)));
    await settle();
    expect(hasInk(root, 260, 60)).toBe(true);
    await context.restore();
    expect([isWebgl(root), hasInk(root, 260, 60), isThere(onOther)]).toEqual([true, true, true]);
    await context.lose();
    expect(hasInk(root, 260, 60)).toBe(true);
    expect(svgIds()).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('does not end the drag of a node', async () => {
    const { root, page, settle, flow } = await open(asItIs);
    const element = root.querySelector('[data-id="a"].angular-flow__node');
    const pointer = async (type: string, x: number, y: number) => {
      (type === 'pointerdown' ? element : document.elementFromPoint(x, y))?.dispatchEvent(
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
      await flow.advance(16);
      await settle();
    };
    const y = () => page.nodes()[0]?.position.y;
    await pointer('pointerdown', 60, 40);
    await pointer('pointermove', 60, 60);
    await pointer('pointermove', 60, 80);
    const context = contextOf(root);
    await context.lose();
    await pointer('pointermove', 60, 120);
    const lost = Number(y());
    expect(lost).toBeGreaterThan(60);
    /** The middle of the line from the moving node to the other one. */
    const isInTheMiddle = () => hasInk(root, 260, Math.round((Number(y()) + 20 + 40) / 2));
    expect([isWebgl(root), isInTheMiddle()]).toEqual([false, true]);
    await context.restore();
    expect([isWebgl(root), isInTheMiddle()]).toEqual([true, true]);
    await pointer('pointermove', 60, 160);
    await pointer('pointerup', 60, 160);
    expect(y()).toBeGreaterThan(lost);
    expect([isWebgl(root), isInTheMiddle()]).toEqual([true, true]);
  });

  it('may be the last thing of a flow', async () => {
    const errors = problems();
    const { root, fixture } = await open(asItIs);
    await contextOf(root).lose();
    fixture.destroy();
    const next = await open(asItIs);
    expect([isWebgl(next.root), next.isThere(onPlain)]).toEqual([true, true]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('is given back when the flow goes', async () => {
    const { root, fixture } = await open(asItIs);
    const context = webglCanvas(root).getContext('webgl2');
    expect(context?.isContextLost()).toBe(false);
    fixture.destroy();
    expect(context?.isContextLost()).toBe(true);
  });
});

describe('without WebGL', () => {
  /** Lets every canvas say no to a kind of context. */
  const refuse = (...kinds: string[]) => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')?.value as (
      this: HTMLCanvasElement,
      ...input: unknown[]
    ) => null;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      kind: string,
      ...more: unknown[]
    ) {
      return kinds.includes(kind) ? null : original.call(this, kind, ...more);
    });
  };

  it('the canvas draws the edges', async () => {
    const errors = problems();
    refuse('webgl2');
    const { root, isThere, page, settle, svgIds } = await open(asItIs);
    expect([isWebgl(root), isThere(onPlain), isThere(onOther)]).toEqual([false, true, true]);
    page.edges.set([other]);
    await settle();
    expect([isThere(onPlain), isThere(onOther)]).toEqual([false, true]);
    expect(svgIds()).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('the canvas draws them where WebGL runs in software only', async () => {
    const ask = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    const { isThere } = await open(asItIs);
    expect(isThere(onPlain)).toBe(true);
    // A browser without a graphics card says no to this, and then it is as if there were no WebGL2.
    expect(ask).toHaveBeenCalledWith('webgl2', expect.objectContaining({ failIfMajorPerformanceCaveat: true }));
  });

  it('and without a canvas too, the edges are SVG', async () => {
    const errors = problems();
    refuse('webgl2', '2d');
    const { svgIds } = await open(asItIs);
    expect(svgIds()).toEqual(['ab', 'cd']);
    expect(errors).not.toHaveBeenCalled();
  });

  const gl = WebGL2RenderingContext.prototype;
  it.each<[string, () => void]>([
    ['the shaders do not work', () => vi.spyOn(gl, 'getProgramParameter').mockReturnValue(false)],
    ['there is no shader', () => vi.spyOn(gl, 'createShader').mockReturnValue(null)],
    ['the graphics card has no room for the edges', () => vi.spyOn(gl, 'getError').mockReturnValue(gl.OUT_OF_MEMORY)],
    ['the canvas is too large for it', () => vi.spyOn(gl, 'drawingBufferWidth', 'get').mockReturnValue(300)],
    ['it goes while it draws', () => vi.spyOn(gl, 'isContextLost').mockReturnValueOnce(false).mockReturnValue(true)],
  ])('the canvas draws the edges when %s', async (_, fail) => {
    const errors = problems();
    fail();
    const { root, isThere, page, settle } = await open(asItIs);
    expect([isWebgl(root), isThere(onPlain), isThere(onOther)]).toEqual([false, true, true]);
    page.viewport.set({ x: 0, y: 30, zoom: 1 });
    await settle();
    expect([isWebgl(root), hasInk(root, 250, 70), hasInk(root, 250, 250)]).toEqual([false, true, true]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('comes back for a graph the graphics card has room for', async () => {
    const error = vi.spyOn(gl, 'getError').mockReturnValue(gl.OUT_OF_MEMORY);
    const { root, page, settle, isThere } = await open(asItIs);
    expect(isWebgl(root)).toBe(false);
    error.mockRestore();
    page.edges.set([other]);
    await settle();
    expect([isWebgl(root), isThere(onPlain), isThere(onOther)]).toEqual([true, false, true]);
  });
});

describe('many flows on one page', () => {
  @Component({
    selector: 'app-many',
    imports: [Wireloom],
    template: `@for (flow of flows(); track flow) {
      <div class="flow" style="position: absolute; width: 600px; height: 400px" [style.top.px]="flow * 10">
        <wire-loom [nodes]="nodes" [edges]="edges" />
      </div>
    }`,
    encapsulation: ViewEncapsulation.None,
  })
  class Many {
    readonly flows = signal<number[]>([]);
    readonly nodes = nodes;
    readonly edges = [plain, other];
  }

  it('all have their edges, also the ones the browser took the context from', async () => {
    const errors = problems();
    TestBed.configureTestingModule({
      providers: [
        provideWireloomTesting({ nodeSize, containerSize: { width: 600, height: 400 } }),
        provideWebglEdgeLayer(),
      ],
    });
    TestBed.createComponent(Look);
    const fixture = TestBed.createComponent(Many);
    // More than a browser has contexts for.
    for (let flow = 0; flow < 20; flow++) {
      fixture.componentInstance.flows.update((before) => [...before, flow]);
      await fixture.whenStable();
    }
    const flows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.flow')];
    expect(flows).toHaveLength(20);
    // The browser takes a context at once and says so in a task of its own, late on a busy machine. Until then the flow
    // cannot know. To look at the pictures of all flows takes long, so that is done once, when it has said so.
    const isTaken = (flow: Element) => webglCanvas(flow).getContext('webgl2')?.isContextLost() === true;
    expect(flows.some(isTaken)).toBe(true);
    const untold = () => flows.filter((flow) => isTaken(flow) && isWebgl(flow)).length;
    await expect.poll(untold, { timeout: 20_000 }).toBe(0);
    expect(flows.filter(isWebgl).length).toBeGreaterThan(8);
    const blank = () => flows.filter((flow) => !hasInk(flow, ...onPlain) || !hasInk(flow, ...onOther)).length;
    expect(blank()).toBe(0);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe('everything else is as on the canvas', () => {
  it('an edge can be clicked, also where it was a moment ago for another', async () => {
    const { root, page, settle } = await open(asItIs);
    const pane = root.querySelector('.angular-flow__pane');
    if (!pane) throw new Error('No pane.');
    await userEvent.click(pane, { position: { x: 250, y: 42 }, force: true });
    await settle();
    expect(page.edges().map(({ selected }) => selected === true)).toEqual([true, false]);
  });

  it('a hidden one, and one with an end that is moved, are not to be seen', async () => {
    const { isThere, page, settle, flow, root } = await open((view) => {
      view.reconnectable.set(true);
    });
    page.edges.set([{ ...plain, hidden: true }, other]);
    await settle();
    expect([isThere(onPlain), isThere(onOther)]).toEqual([false, true]);
    const pane = root.querySelector('.angular-flow__pane');
    if (!pane) throw new Error('No pane.');
    await userEvent.hover(pane, { position: { x: 250, y: 220 }, force: true });
    await settle();
    const target = root.querySelectorAll('svg circle[wlReconnectAnchor]')[1];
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
    pointer('pointerdown', 450, 190);
    pointer('pointermove', 460, 300);
    await flow.advance(16);
    expect(isThere(onOther)).toBe(false);
    pointer('pointermove', 300, 350);
    pointer('pointerup', 300, 350);
    await settle();
    await flow.advance(16);
    expect([isWebgl(root), isThere(onOther)]).toEqual([true, true]);
  });

  it('dashes move, but not out of view and not for a person who wants no motion', async () => {
    const draws = countDraws();
    const { page, settle, flow, root } = await open((view) => {
      view.edges.set([{ ...plain, animated: true }]);
    });
    const later = async () => {
      await flow.advance(130);
      const before = draws.count;
      const { data } = pictureOf(root);
      await flow.advance(130);
      return [draws.count > before, pictureOf(root).data.some((value, index) => value !== data[index])];
    };
    expect(await later()).toEqual([true, true]);
    page.viewport.set({ x: 0, y: 1000, zoom: 1 });
    await settle();
    expect(await later()).toEqual([false, false]);
    page.viewport.set({ x: 0, y: 0, zoom: 1 });
    await settle();
    expect(await later()).toEqual([true, true]);
    page.edges.set([{ ...plain, animated: true, hidden: true }]);
    await settle();
    expect(await later()).toEqual([false, false]);
    page.edges.set([plain]);
    await settle();
    expect(await later()).toEqual([false, false]);
  });

  it('small nodes are pictures without an element, and the theme is followed', async () => {
    const { page, root, settle, flow } = await open(
      (view) => {
        view.edges.set([{ ...plain, style: { strokeWidth: 4 } }]);
      },
      { levelOfDetail: { below: 0.5 } },
    );
    const colour = async (x: number, y: number) => {
      await flow.advance(16);
      const { data, width } = pictureOf(root);
      return [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)].join();
    };
    expect(await colour(250, 40)).toBe('177,177,183');
    page.scheme.set('dark');
    await expect.poll(() => colour(250, 40)).toBe('62,62,62');
    expect(root.querySelectorAll('.angular-flow__node')).not.toHaveLength(0);
    page.viewport.set({ x: 0, y: 0, zoom: 0.2 });
    await settle();
    expect(root.querySelectorAll('.angular-flow__node')).toHaveLength(0);
    await expect.poll(() => colour(90, 8)).toBe('30,30,30');
  });

  it('a copy of the page as an image has the lines, at any time', async () => {
    const { root } = await open(asItIs);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const image = new Image();
    image.src = webglCanvas(root).toDataURL();
    await image.decode();
    const context = new OffscreenCanvas(600, 400).getContext('2d');
    context?.drawImage(image, 0, 0);
    expect(context?.getImageData(250, 39, 1, 2).data.some((value) => value > 0)).toBe(true);
  });

  it('labels are painted where they can be seen, and only there', async () => {
    const paint = vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText');
    const painted = async (act: () => void) => {
      paint.mockClear();
      act();
      await settle();
      await flow.advance(16);
      return [...new Set(paint.mock.calls.map(([text]) => text))];
    };
    const { page, settle, flow } = await open((view) => {
      view.edges.set([
        { ...plain, label: 'above' },
        { ...other, label: 'below' },
      ]);
    });
    const look = (y: number) => () => {
      page.viewport.set({ x: 0, y, zoom: 1 });
    };
    expect(await painted(look(1))).toEqual(['above', 'below']);
    expect(await painted(look(-120))).toEqual(['below']);
    expect(await painted(look(300))).toEqual(['above']);
  });

  it('a flow with another layer has no canvas for WebGL', async () => {
    class Nothing extends EdgeLayer {
      override draws(): boolean {
        return false;
      }
      override create(): EdgeRenderer | null {
        return null;
      }
    }
    const { root, svgIds } = await openPage(
      (page) => {
        page.nodes.set(nodes);
        page.edges.set([plain, other]);
      },
      [provideWebglEdgeLayer(), provideEdgeLayer(() => new Nothing())],
    );
    expect(svgIds()).toEqual(['ab', 'cd']);
    expect(root.querySelector('canvas')).toBeNull();
  });

  it('the renderer is changed while the flow runs, and the edges are always there once', async () => {
    const { root, flow, settle, isThere, svgIds } = await open(asItIs);
    const choice = flow.runtime.edgeLayer.choiceOf?.(flow.runtime.edges);
    if (!choice) throw new Error('The layer has a choice.');
    expect([choice.available, choice.current()]).toEqual([['svg', 'canvas', 'webgl'], 'webgl']);
    const show = async (name: 'svg' | 'canvas' | 'webgl') => {
      choice.current.set(name);
      await settle();
      await flow.advance(16);
      return [svgIds().length, isWebgl(root), isThere(onPlain), isThere(onOther)];
    };
    expect(await show('canvas')).toEqual([0, false, true, true]);
    expect(await show('webgl')).toEqual([0, true, true, true]);
    expect((await show('svg')).slice(0, 1)).toEqual([2]);
    expect([isThere(onPlain), isThere(onOther)]).toEqual([false, false]);
    expect(await show('webgl')).toEqual([0, true, true, true]);
    expect(await show('canvas')).toEqual([0, false, true, true]);
  });

  it('the canvas goes with the last edge and comes with the next', async () => {
    const { page, settle, root, isThere } = await open(asItIs);
    page.edges.set([]);
    await settle();
    expect(isThere(onPlain)).toBe(false);
    page.edges.set([plain]);
    await settle();
    expect([isWebgl(root), isThere(onPlain)]).toEqual([true, true]);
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
    readonly edges = signal<Edge[]>([plain, other]);
  }

  it('sends SVG, and WebGL takes over after the hydration without a gap', async () => {
    const providers = [provideClientHydration(), provideWebglEdgeLayer()];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    expect(parsed.querySelectorAll('.angular-flow__edge-path')).toHaveLength(2);
    expect(parsed.querySelector('canvas')).toBeNull();
    document.body.replaceChildren(...[...parsed.body.childNodes].map((child) => document.importNode(child, true)));
    const element = document.querySelector('.angular-flow__node');

    const errors = problems();
    const gaps: string[] = [];
    let watching = true;
    const watch = () => {
      const svg = document.querySelectorAll('.angular-flow__edge').length;
      if (svg < 2 && !hasInk(document, ...onOther)) gaps.push(String(svg));
      if (watching) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    const app = await bootstrapApplication(App, { providers });
    await app.injector.get(ApplicationRef).whenStable();
    await expect.poll(() => document.querySelectorAll('.angular-flow__edge')).toHaveLength(0);
    watching = false;
    expect(gaps).toEqual([]);
    expect([isWebgl(document), hasInk(document, ...onOther)]).toEqual([true, true]);
    expect(document.querySelector('.angular-flow__node')).toBe(element);
    expect(errors).not.toHaveBeenCalled();
    app.destroy();
    document.body.replaceChildren();
  });
});
