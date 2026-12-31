import { MarkerType, type Edge } from '@wireloom/kernel';
import { ManualClock, edgeFlags, type EdgeScene } from '@wireloom/primitives';
import { appearanceOf } from './appearance';
import { CanvasEdgeRenderer, type RendererHost } from './canvas-edge-renderer';
import { FakeContext } from './fake-context.test-d';

type Curve = readonly number[];
/** A line as the kernel writes one. */
const line = (x: number, y: number, x2: number, y2: number): Curve => [
  x,
  y,
  x + (x2 - x) / 3,
  y + (y2 - y) / 3,
  x + ((x2 - x) * 2) / 3,
  y + ((y2 - y) * 2) / 3,
  x2,
  y2,
];

function sceneOf(edges: readonly (Partial<Edge> & { curves?: readonly Curve[] })[]): EdgeScene {
  const curves = edges.map(({ curves: own }, index) => own ?? [line(0, index, 100, index)]);
  const first = [0];
  for (const own of curves) first.push((first.at(-1) ?? 0) + own.length);
  return {
    edges: edges.map((look, index) => ({ id: String(index), source: 'a', target: 'b', ...look })),
    curves: new Float32Array(curves.flat(2)),
    first: new Uint32Array(first),
    flags: new Uint8Array(edges.map(({ hidden }) => (hidden ? edgeFlags.hidden : 0))),
    interaction: new Float32Array(edges.map(() => 20)),
  };
}

const view = { x: 0, y: 0, zoom: 1, width: 200, height: 100, dpr: 1 };

/** The queries of the page, with the ones that are asked for now. */
function fakeMedia() {
  const queries = new Map<string, EventTarget & { matches: boolean }>();
  vi.stubGlobal('matchMedia', (query: string) => {
    const known = queries.get(query) ?? Object.assign(new EventTarget(), { matches: false });
    queries.set(query, known);
    return known;
  });
  return (query: string, matches = true) => {
    const asked = queries.get(query);
    if (!asked) throw new Error(`Nobody asks for ${query}.`);
    asked.matches = matches;
    asked.dispatchEvent(new Event('change'));
  };
}

function start(host: Partial<RendererHost> = {}) {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  canvas.style.fontFamily = 'serif';
  const context = new FakeContext();
  const clock = new ManualClock();
  const shows = vi.fn();
  const renderer = new CanvasEdgeRenderer(canvas, context as unknown as CanvasRenderingContext2D, {
    clock,
    labelFontSize: 10,
    look: (edge) => appearanceOf(edge, null),
    labelPosition: () => ({ x: 50, y: 50 }),
    leftOut: () => undefined,
    usesWebgl: () => false,
    nodes: () => [],
    reacts: () => undefined,
    shows,
    ...host,
  });
  const draw = (...edges: Parameters<typeof sceneOf>[0]) => {
    renderer.setScene(sceneOf(edges));
    renderer.draw(view);
    return context.take();
  };
  return { canvas, context, clock, renderer, draw, shows };
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('strokes', () => {
  it('has one for neighbours that look the same', () => {
    const { draw } = start();
    const red = { style: { stroke: 'red' } };
    const strokes = draw({}, {}, red, red, {});
    expect(strokes.map(({ path }) => path)).toEqual([
      ['M0,0', 'L100,0', 'M0,1', 'L100,1'],
      ['M0,2', 'L100,2', 'M0,3', 'L100,3'],
      ['M0,4', 'L100,4'],
    ]);
    expect(strokes[1]?.color).toBe('red');
  });

  it('ends one after 200 curves, and after each faded edge', () => {
    const { draw } = start();
    const strokes = draw(...Array.from({ length: 401 }, () => ({ curves: [line(0, 0, 9, 9)] })));
    expect(strokes.map(({ path }) => path.length)).toEqual([400, 400, 2]);
    const faded = { style: { opacity: 0.5 } };
    expect(draw(faded, faded).map(({ alpha }) => alpha)).toEqual([0.5, 0.5]);
  });

  it('joins the curves of an edge, and leaves a gap where they have one', () => {
    const { draw } = start();
    const [stroke] = draw({ curves: [line(0, 0, 9, 0), [9, 0, 9, 5, 9, 5, 20, 9], line(30, 9, 40, 9)] });
    expect(stroke?.path).toEqual(['M0,0', 'L9,0', 'C9,5,9,5,20,9', 'M30,9', 'L40,9']);
  });

  it('draws only what can be seen', () => {
    const { draw } = start({ leftOut: () => '5' });
    const at = (x: number, y: number) => ({ curves: [line(x, y, x + 10, y + 10)] });
    const strokes = draw(at(0, 0), at(300, 0), at(-90, 0), at(0, 300), at(0, -90), at(5, 5), { hidden: true });
    expect(strokes.map(({ path }) => path)).toEqual([['M0,0', 'L10,10']]);
  });

  it('draws no line of no width, and what else the edge has', () => {
    const { draw } = start();
    const drawn = draw({ style: { strokeWidth: 0 }, label: 'x' });
    expect(drawn.map(({ how }) => how)).toEqual(['fill', 'text']);
  });

  it('draws nothing without a scene, for an edge that is for SVG, and after its end', () => {
    const { renderer, context, draw, shows } = start();
    renderer.update([0]);
    renderer.draw(view);
    expect(context.take()).toEqual([]);
    expect(draw({ className: 'mine' })).toEqual([]);
    renderer.request();
    renderer.destroy();
    expect(shows).toHaveBeenLastCalledWith(undefined);
    expect(context.take()).toEqual([]);
  });

  it('reads an edge again that has moved', () => {
    const { renderer, context } = start();
    const scene = sceneOf([{ curves: [line(300, 0, 310, 0)] }]);
    renderer.setScene(scene);
    renderer.draw(view);
    expect(context.take()).toEqual([]);
    scene.curves.set(line(0, 7, 10, 7));
    renderer.update([0, 8]);
    renderer.draw(view);
    expect(context.take()).toHaveLength(1);
  });
});

describe('the canvas', () => {
  it('has the pixels of the screen, and is only cleared while its size stays', () => {
    const { canvas, context, renderer, clock } = start();
    const change = fakeMedia();
    const other = start();
    renderer.draw({ ...view, x: 10, y: 20, zoom: 2, dpr: 3 });
    expect([canvas.width, canvas.height]).toEqual([600, 300]);
    expect(context.cleared).toBe(0);
    renderer.setScene(sceneOf([{}]));
    renderer.draw({ ...view, x: 10, y: 20, zoom: 2, dpr: 3 });
    expect(context.cleared).toBe(1);
    expect(context.transform).toEqual([6, 0, 0, 6, 30, 60]);
    expect(clock.now()).toBe(0);

    // The window goes to a screen with twice as many pixels, and later to one with as many again.
    other.renderer.setScene(sceneOf([{}]));
    other.renderer.draw(view);
    vi.stubGlobal('devicePixelRatio', 2);
    change('(resolution: 1dppx)');
    other.clock.advance(16);
    expect(other.canvas.width).toBe(400);
    vi.stubGlobal('devicePixelRatio', 1);
    change('(resolution: 2dppx)');
    other.clock.advance(16);
    expect(other.canvas.width).toBe(200);
  });

  it('draws again when the graphics card has been reset', () => {
    const { canvas, draw, context, clock } = start();
    draw({});
    canvas.dispatchEvent(new Event('contextrestored'));
    clock.advance(16);
    expect(context.take()).toHaveLength(1);
  });

  it('draws once more when the fonts of the page have come', () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    const { draw, context, clock, renderer } = start();
    fonts.dispatchEvent(new Event('loadingdone'));
    clock.advance(16);
    expect(context.take()).toEqual([]);
    draw({ label: 'x' });
    fonts.dispatchEvent(new Event('loadingdone'));
    clock.advance(16);
    expect(context.take()).toHaveLength(3);
    renderer.destroy();
    Reflect.deleteProperty(document, 'fonts');
  });
});

describe('animated edges', () => {
  it('move their dashes with the clock, and ask for frames only while one is to be seen', () => {
    const { draw, clock, context, renderer } = start();
    expect(draw({ animated: true })).toMatchObject([{ dash: [5], dashOffset: 10 }]);
    clock.advance(125);
    expect(context.take().at(-1)?.dashOffset).toBeCloseTo(7.5, 0);
    renderer.draw({ ...view, x: 1000 });
    context.take();
    context.cleared = 0;
    clock.advance(100);
    // The frame that was asked for before.
    expect(context.cleared).toBeLessThan(2);
    expect(context.take()).toEqual([]);
  });

  it('stand still for a person who wants that', () => {
    const change = fakeMedia();
    const { draw, clock, context } = start();
    draw({ animated: true });
    change('(prefers-reduced-motion: reduce)');
    clock.advance(16);
    expect(context.take()).toMatchObject([{ dash: [5], dashOffset: 0 }]);
    clock.advance(100);
    expect(context.take()).toEqual([]);
    change('(prefers-reduced-motion: reduce)', false);
    clock.advance(50);
    expect(context.take().length).toBeGreaterThan(1);
  });
});

describe('markers and labels', () => {
  it('fills and strokes the markers of one look together', () => {
    const { draw } = start();
    const closed = { type: MarkerType.ArrowClosed, color: 'red' };
    const drawn = draw(
      { markerEnd: closed, markerStart: closed },
      { markerEnd: closed },
      { markerEnd: { ...closed, color: 'blue' } },
      { markerEnd: { type: MarkerType.Arrow, strokeWidth: 0 } },
    );
    expect(drawn.map(({ how, color }) => `${how} ${color}`).slice(1)).toEqual([
      'fill red',
      'stroke red',
      'fill blue',
      'stroke blue',
    ]);
    expect(drawn[1]?.path.filter((command) => command.startsWith('M'))).toHaveLength(3);
  });

  it('turns a marker into the direction of the line, also where a control point is on its end', () => {
    const { draw } = start();
    const tip = (curve: Curve, look: Partial<Edge>) => draw({ curves: [curve], ...look })[1]?.path;
    const markerEnd = { type: MarkerType.ArrowClosed };
    const down = [50, 0, 50, 0, 50, 30, 50, 30];
    const right = [0, 50, 0, 50, 30, 50, 30, 50];
    expect(tip(down, { markerEnd })?.map((command) => command.slice(1))).not.toEqual(
      tip(right, { markerEnd })?.map((command) => command.slice(1)),
    );
    // A line that is a point has the direction of the x axis, as in a browser.
    const point = Array.from({ length: 8 }, () => 30);
    const flat = tip([0, 30, 0, 30, 30, 30, 30, 30], { markerEnd });
    expect(tip(point, { markerEnd })).toEqual(flat);
    expect(tip(point, { markerEnd: { ...markerEnd, orient: '0' } })).toEqual(flat);
  });

  it('draws a label on its background, and tells which one is at a point', () => {
    const { draw, renderer } = start();
    const [, background, text] = draw({ label: 'abcd', labelStyle: { fill: 'red' }, labelBgStyle: { fill: 'blue' } });
    expect(background).toMatchObject({ how: 'fill', color: 'blue', path: ['O28,40,44,20,2'] });
    expect(text).toMatchObject({ how: 'text', color: 'red', path: ['abcd30,53'] });
    draw({ label: 'abcd' }, {}, { label: 'ab', labelShowBg: false });
    expect(renderer.labelAt({ x: 50, y: 50 })).toBe('2');
    expect(renderer.labelAt({ x: 31, y: 50 })).toBe('0');
    expect(renderer.labelAt({ x: 27, y: 50 })).toBeUndefined();
  });

  it('draws a label whose line is out of view, and no label without a place', () => {
    const curves = [line(500, 0, 600, 0)];
    expect(
      start()
        .draw({ label: 'x', curves })
        .map(({ how }) => how),
    ).toContain('text');
    const { draw } = start({ labelPosition: () => undefined });
    expect(draw({ label: 'x' })).toHaveLength(1);
  });
});

describe('nodes as pictures', () => {
  const picture = (x: number, y: number, x2: number, y2: number) => ({
    bounds: { x, y, x2, y2 },
    isGroup: false,
    isSelected: false,
  });

  it('has the ones with children below the others, and leaves out what is out of view', () => {
    const { draw } = start({
      nodes: () => [
        picture(10, 10, 20, 20),
        picture(900, 0, 910, 10),
        { ...picture(0, 0, 50, 50), isGroup: true },
        picture(30, 30, 40, 45),
        { isGroup: false, isSelected: false },
      ],
    });
    const drawn = draw().filter(({ how }) => how === 'fill');
    expect(drawn.map(({ path }) => path)).toEqual([['R0,0,50,50'], ['R10,10,10,10', 'R30,30,10,15']]);
  });
});
