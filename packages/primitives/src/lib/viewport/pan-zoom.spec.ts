import { signal, type Injector, type Provider } from '@angular/core';
import type { CoordinateExtent, KeyCode, ModifierKeys, Viewport } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import { provideWireloom, withKeymap } from '../config';
import {
  FlowClock,
  FlowEvents,
  FlowMeasurer,
  FlowOptions,
  InputPipeline,
  Keymap,
  NodesState,
  ViewportState,
} from '../contracts';
import {
  FakeNodesState,
  SampleDriver,
  createFlowInjector,
  paneTarget,
  provideFake,
  targetOf,
  testNode,
} from '../testing-internal';
import {
  gesturePriorities,
  type FlowGesture,
  type FlowOptionSource,
  type FlowOptionValues,
  type FlowTarget,
  type PointerSample,
  type TargetEvent,
} from '../types';
import { PanZoom } from './pan-zoom';

const inInjector = (options: Partial<FlowOptionValues>): FlowOptionSource =>
  Object.fromEntries(Object.entries(options).map(([name, value]) => [name, signal(value)]));

function setup(options: Partial<FlowOptionValues> = {}, ...providers: readonly Provider[]) {
  const clock = new ManualClock();
  const nodes = new FakeNodesState();
  nodes.setNodes([testNode('free', 0, 0), testNode('fixed', 200, 0, { draggable: false })]);
  const injector: Injector = createFlowInjector(
    { provide: FlowClock, useValue: clock },
    { provide: NodesState, useValue: nodes },
    provideFake(FlowMeasurer, { containerRect: () => ({ x: 100, y: 50, width: 800, height: 600 }) }),
    ...providers,
  );
  injector.get(FlowOptions).connect(inInjector(options));
  // The behaviour of the keyboard does this in a flow: a key is only heard by a keymap that is there.
  injector.get(Keymap);
  const state = injector.get(ViewportState);
  state.setSize({ width: 800, height: 600 });
  const pipeline = injector.get(InputPipeline);
  const log: string[] = [];
  const events = injector.get(FlowEvents);
  for (const name of ['moveStart', 'move', 'moveEnd', 'paneScroll', 'paneContextMenu'] as const) {
    events.on(name, () => log.push(name));
  }
  const driver = new SampleDriver(pipeline, clock);
  /** A finger, at a point of the pane. */
  const touch = (type: PointerSample['type'], id: number, x: number, y: number, target: FlowTarget = paneTarget) => {
    const sample = { pointerId: 10 + id, pointerType: 'touch', isPrimary: id === 0 } as const;
    if (type === 'down') driver.down({ x, y }, target, sample);
    else {
      const at = { client: { x, y }, container: { x, y }, flow: { x, y } };
      if (type === 'move') driver.move({ x, y }, target, sample);
      else driver.up(target, { ...sample, ...at });
    }
  };
  const doubleClick = (target: FlowTarget = paneTarget, init: MouseEventInit = {}) => {
    const event = new MouseEvent('dblclick', { clientX: 300, clientY: 150, cancelable: true, ...init });
    const click: TargetEvent = { type: 'double-click', part: target.part, target, event };
    injector.get(PanZoom).doubleClick(click);
    return event;
  };
  return { injector, state, clock, driver, log, nodes, touch, doubleClick, viewport: () => state.viewport(), pipeline };
}

/** The flow point at a point of the pane. */
const under = (x: number, y: number, viewport: Viewport): number[] => [
  (x - viewport.x) / viewport.zoom,
  (y - viewport.y) / viewport.zoom,
];
const expectClose = (actual: number[], expected: number[]): void => {
  actual.forEach((value, i) => {
    expect(value).toBeCloseTo(expected[i] ?? NaN, 9);
  });
};
const at = (x: number, y: number) => ({ x, y });
const start = { x: 0, y: 0, zoom: 1 };
const node = (id: string) => targetOf({ kind: 'node', id });
const edge = targetOf({ kind: 'edge', id: 'e' }, { boundaries: ['nopan'] });
const nodesSelection = targetOf({ kind: 'nodes-selection' }, { boundaries: ['nopan'] });

describe('pan by dragging', () => {
  it('moves the viewport by the pointer delta, at every move', () => {
    const { driver, viewport, log } = setup();
    driver.down(at(100, 100));
    driver.move(at(110, 105));
    expect(viewport()).toEqual({ x: 10, y: 5, zoom: 1 });
    driver.move(at(90, 140));
    expect(viewport()).toEqual({ x: -10, y: 40, zoom: 1 });
    driver.up();
    expect(log).toEqual(['moveStart', 'move', 'move', 'moveEnd']);
  });

  it('is a click below the threshold', () => {
    const { driver, viewport, log } = setup({ paneDragThreshold: 10 });
    driver.drag(at(0, 0), at(10, 0));
    expect([viewport(), log]).toEqual([start, []]);
    driver.drag(at(0, 0), at(11, 0));
    expect(viewport().x).toBe(11);
  });

  it.each([
    [true, 0, true],
    [true, 1, true],
    [true, 2, false],
    [false, 0, false],
    [false, 1, false],
    [[1, 2], 0, false],
    [[1, 2], 1, true],
    [[1, 2], 2, true],
  ])('with panOnDrag %j the button %d pans: %s', (panOnDrag, button, pans) => {
    const { driver, viewport } = setup({ panOnDrag });
    driver.down(at(0, 0), paneTarget, { button });
    driver.move(at(20, 0));
    driver.up(paneTarget, { button });
    expect(viewport().x).toBe(pans ? 20 : 0);
  });

  it('asks for the context menu with the right button when it was no drag', () => {
    const { driver, log } = setup({ panOnDrag: [0, 2], paneDragThreshold: 5 });
    const right = { button: 2 };
    driver.down(at(0, 0), paneTarget, right);
    driver.move(at(3, 0));
    driver.up(paneTarget, right);
    expect(log).toEqual(['paneContextMenu']);
    driver.down(at(0, 0), paneTarget, right);
    driver.move(at(30, 0));
    driver.up(paneTarget, right);
    expect(log.filter((name) => name === 'paneContextMenu')).toHaveLength(1);
    log.length = 0;
    // The menu of a node belongs to the node.
    driver.down(at(0, 0), node('fixed'), right);
    driver.up(node('fixed'), right);
    expect(log).toEqual([]);
  });

  it('starts on a node that cannot be dragged, and not on one that can', () => {
    const { driver, viewport, nodes } = setup();
    driver.drag(at(0, 0), at(20, 0), node('fixed'));
    expect(viewport().x).toBe(20);
    driver.drag(at(0, 0), at(20, 0), node('free'));
    expect(viewport().x).toBe(20);
    nodes.setNodes([testNode('free', 0, 0)]);
    const locked = setup({ nodesDraggable: false });
    locked.driver.drag(at(0, 0), at(20, 0), node('free'));
    expect(locked.viewport().x).toBe(20);
  });

  it.each([
    ['a node', node('free')],
    ['an edge', edge],
    ['the box around the selected nodes', nodesSelection],
  ])('pans with the middle button over %s, when the button may', (_name, target) => {
    const { driver, viewport } = setup();
    const middle = (flow: SampleDriver) => {
      flow.down(at(0, 0), target, { button: 1 });
      flow.move(at(20, 0));
      flow.up(target, { button: 1 });
    };
    middle(driver);
    expect(viewport().x).toBe(20);
    const without = setup({ panOnDrag: [0] });
    middle(without.driver);
    expect(without.viewport().x).toBe(0);
  });

  it('starts a movement with the press when there is no threshold', () => {
    const { driver, log } = setup({ paneDragThreshold: 0 });
    driver.drag(at(0, 0), at(1, 0), paneTarget, 1);
    expect(log).toEqual(['moveStart', 'move', 'moveEnd']);
  });

  it('stays inside the translate extent', () => {
    const translateExtent: CoordinateExtent = [
      [-50, -50],
      [900, 700],
    ];
    const { driver, viewport } = setup({ translateExtent });
    driver.drag(at(0, 0), at(200, 200));
    expect(viewport()).toEqual({ x: 50, y: 50, zoom: 1 });
    driver.drag(at(0, 0), at(-900, -900));
    expect(viewport()).toEqual({ x: -100, y: -100, zoom: 1 });
  });

  it('keeps what it did when the browser takes the pointer', () => {
    const { driver, viewport, log } = setup();
    driver.down(at(0, 0));
    driver.move(at(20, 0));
    driver.cancel();
    expect([viewport().x, log.at(-1)]).toEqual([20, 'moveEnd']);
    driver.drag(at(0, 0), at(5, 0));
    expect(viewport().x).toBe(25);
  });

  it('ends a transition with the press', async () => {
    const { driver, state, clock, viewport } = setup();
    const animated = state.setViewport({ x: 100, y: 0, zoom: 1 }, { duration: 300 });
    clock.advance(100);
    driver.down(at(0, 0));
    expect(await animated).toBe(false);
    expect(clock.scheduled).toBe(0);
    const { x } = viewport();
    expect(x).toBeGreaterThan(0);
    clock.advance(100);
    driver.up();
    expect(viewport().x).toBe(x);
  });

  it('leaves a transition alone that a press on a node does not touch', () => {
    const { driver, state, clock } = setup();
    void state.setViewport({ x: 100, y: 0, zoom: 1 }, { duration: 300 });
    clock.advance(100);
    driver.down(at(0, 0), targetOf({ kind: 'node', id: 'free' }, { boundaries: ['nopan'] }));
    expect(clock.scheduled).toBeGreaterThan(0);
  });
});

describe('the wheel zooms', () => {
  it('around the pointer', () => {
    const { driver, viewport } = setup();
    const before = under(300, 200, viewport());
    driver.wheel({ y: -100 }, at(300, 200));
    // 2 ** (100 * 0.002), as d3-zoom.
    expect(viewport().zoom).toBeCloseTo(2 ** 0.2, 12);
    expectClose(under(300, 200, viewport()), before);
    expect(driver.prevented).toHaveLength(1);
  });

  it('by the delta mode', () => {
    const lines = setup();
    lines.pipeline.dispatch({
      ...{ kind: 'wheel', deltaX: 0, deltaY: -3, deltaMode: 1, time: 0, target: paneTarget },
      ...{ client: at(0, 0), container: at(0, 0), flow: at(0, 0), preventDefault: () => undefined },
      modifiers: { shift: false, control: false, alt: false, meta: false },
      event: new WheelEvent('wheel'),
    });
    expect(lines.viewport().zoom).toBeCloseTo(2 ** (3 * 0.05), 12);
  });

  it('to exactly the limits', () => {
    const { driver, viewport, doubleClick, clock, state } = setup({ minZoom: 0.25, maxZoom: 3 });
    for (let i = 0; i < 20; i++) driver.wheel({ y: -500 }, at(10, 10));
    expect(viewport().zoom).toBe(3);
    doubleClick();
    clock.advance(300);
    expect(viewport().zoom).toBe(3);
    for (let i = 0; i < 20; i++) driver.wheel({ y: 500 }, at(10, 10));
    expect(viewport().zoom).toBe(0.25);
    void state.zoomBy(0.1);
    expect(viewport().zoom).toBe(0.25);
  });

  it('not with zoomOnScroll off, and leaves the page alone without preventScrolling', () => {
    const off = setup({ zoomOnScroll: false });
    off.driver.wheel({ y: -100 });
    expect([off.viewport().zoom, off.driver.prevented.length]).toEqual([1, 1]);
    const page = setup({ preventScrolling: false });
    page.driver.wheel({ y: -100 });
    expect([page.viewport().zoom, page.driver.prevented.length]).toEqual([1, 0]);
    page.driver.hold({ control: true });
    page.driver.wheel({ y: -10 });
    expect(page.viewport().zoom).toBeGreaterThan(1);
  });

  it('not in an area that keeps the wheel', () => {
    const { driver, viewport } = setup();
    driver.wheel({ y: -100 }, at(0, 0), targetOf({ kind: 'node', id: 'free' }, { boundaries: ['nowheel'] }));
    expect(viewport().zoom).toBe(1);
  });

  it.each([true, false])('with the control key as a pinch, with panOnScroll %s', (panOnScroll) => {
    const { driver, viewport } = setup({ panOnScroll });
    driver.hold({ control: true });
    driver.wheel({ y: -10 }, at(100, 100));
    expect(viewport().zoom).toBeCloseTo(2 ** 0.02, 12);
    expectClose(under(100, 100, viewport()), [100, 100]);
    const without = setup({ panOnScroll, zoomOnPinch: false });
    without.driver.hold({ control: true });
    without.driver.wheel({ y: -10 }, at(100, 100));
    expect(without.viewport().zoom).toBe(1);
  });

  it('while the pane is dragged', () => {
    const { driver, viewport } = setup();
    driver.down(at(100, 100));
    driver.move(at(120, 100));
    driver.wheel({ y: -100 }, at(120, 100));
    expect(viewport().zoom).toBeCloseTo(2 ** 0.2, 12);
    driver.move(at(140, 100));
    expectClose(under(140, 100, viewport()), [100, 100]);
  });
});

describe('the wheel pans', () => {
  it('by its delta times the speed', () => {
    const { driver, viewport } = setup({ panOnScroll: true });
    driver.wheel({ x: 10, y: 40 });
    expect(viewport()).toEqual({ x: -5, y: -20, zoom: 1 });
    const fast = setup({ panOnScroll: true, panOnScrollSpeed: 2 });
    fast.driver.wheel({ x: 10, y: 40 });
    expect(fast.viewport()).toEqual({ x: -20, y: -80, zoom: 1 });
  });

  it('in the direction of the mode, and sideways with shift outside macOS', () => {
    const { driver, viewport } = setup({ panOnScroll: true, panOnScrollMode: 'vertical' });
    driver.wheel({ x: 10, y: 40 });
    expect(viewport()).toMatchObject({ y: -20 });
    expect(viewport().x).toBeCloseTo(0);
    const sideways = setup({ panOnScroll: true, panOnScrollMode: 'horizontal' });
    sideways.driver.wheel({ x: 10, y: 40 });
    expect(sideways.viewport().x).toBe(-5);
    expect(sideways.viewport().y).toBeCloseTo(0);
    const free = setup({ panOnScroll: true });
    free.driver.hold({ shift: true });
    free.driver.wheel({ y: 40 });
    expect(free.viewport().x).toBe(-20);
    expect(free.viewport().y).toBeCloseTo(0);
  });

  it('and ends once, 150 ms after the last turn', () => {
    const { driver, clock, log } = setup({ panOnScroll: true });
    driver.wheel({ y: 10 });
    clock.advance(100);
    driver.wheel({ y: 10 });
    clock.advance(149);
    expect(log).not.toContain('moveEnd');
    clock.advance(1);
    clock.advance(1000);
    // As upstream, the first turn is the start alone.
    expect(log).toEqual(['moveStart', 'move', 'moveEnd']);
  });
});

describe('two fingers', () => {
  it('zoom around the point between them and pan with it, until the last one is lifted', () => {
    const { touch, viewport, log } = setup();
    touch('down', 0, 300, 300);
    touch('down', 1, 400, 300);
    touch('move', 0, 260, 340);
    touch('move', 1, 460, 340);
    const flow = viewport();
    expect(flow.zoom).toBeCloseTo(2, 9);
    expectClose(under(360, 340, flow), [350, 300]);
    touch('up', 0, 260, 340);
    touch('move', 1, 470, 340);
    expect(viewport().x).toBeCloseTo(flow.x + 10, 9);
    touch('up', 1, 470, 340);
    expect(log.filter((name) => name !== 'move')).toEqual(['moveStart', 'moveEnd']);
  });

  it('take over a pan that runs, and a finger that is put down again', () => {
    const { touch, viewport, log } = setup();
    touch('down', 0, 300, 300);
    touch('move', 0, 320, 300);
    touch('down', 1, 420, 300);
    touch('up', 0, 320, 300);
    touch('down', 0, 320, 300);
    touch('move', 0, 345, 300);
    expect(viewport().zoom).toBeCloseTo(0.75, 9);
    // A third finger changes nothing.
    touch('down', 2, 500, 500);
    touch('move', 2, 600, 600);
    expect(viewport().zoom).toBeCloseTo(0.75, 9);
    expect(log.filter((name) => name !== 'move')).toEqual(['moveStart']);
  });

  it('do nothing with zoomOnPinch off, and on a node or an edge', () => {
    const off = setup({ zoomOnPinch: false });
    off.touch('down', 0, 300, 300);
    off.touch('down', 1, 400, 300);
    off.touch('move', 1, 500, 300);
    expect(off.viewport().zoom).toBe(1);
    for (const target of [node('free'), edge]) {
      const { touch, viewport } = setup();
      touch('down', 0, 300, 300);
      touch('down', 1, 400, 300, target);
      touch('move', 1, 500, 300, target);
      expect(viewport().zoom).toBe(1);
    }
    const slider = setup();
    slider.touch('down', 0, 300, 300, targetOf({ kind: 'pane' }, { boundaries: ['nopan'] }));
    slider.touch('down', 1, 400, 300);
    slider.touch('move', 1, 500, 300);
    // The one beside it is alone, and pans.
    expect(slider.viewport()).toEqual({ x: 100, y: 0, zoom: 1 });
  });

  it('take a node from its drag', () => {
    const { touch, viewport, pipeline } = setup();
    pipeline.addGesture(holding('node-drag', ['pinch']));
    touch('down', 0, 300, 300, node('free'));
    touch('move', 0, 310, 300, node('free'));
    touch('down', 1, 410, 300);
    touch('move', 1, 510, 300);
    expect(viewport().zoom).toBeCloseTo(2, 9);
  });

  it('zoom when the first one is on an edge', () => {
    const { touch, viewport } = setup();
    touch('down', 0, 300, 300, edge);
    touch('down', 1, 400, 300);
    touch('move', 1, 500, 300);
    expect(viewport().zoom).toBeCloseTo(2, 9);
  });

  it('do not move the viewport while a connection is made', () => {
    const { touch, viewport, pipeline } = setup();
    pipeline.addGesture(holding('connect'));
    touch('down', 0, 300, 300, node('free'));
    touch('move', 0, 310, 300, node('free'));
    touch('down', 1, 410, 300);
    touch('move', 1, 510, 300);
    expect(viewport()).toEqual(start);
  });

  it('keep what they did when the browser takes one', () => {
    const { touch, viewport, driver, log } = setup();
    touch('down', 0, 300, 300);
    touch('down', 1, 400, 300);
    touch('move', 1, 500, 300);
    driver.move(at(0, 0), paneTarget, { type: 'cancel', pointerId: 11, pointerType: 'touch' });
    expect([viewport().zoom, log.at(-1)]).toEqual([2, 'moveEnd']);
  });
});

/** A gesture that owns every press on a node. */
function holding(name: string, yieldsTo: readonly string[] = []): FlowGesture {
  const nothing = (): undefined => undefined;
  return {
    name,
    priority: gesturePriorities.connect,
    yieldsTo,
    recognize: ({ target }) =>
      target.owner ? { start: () => ({ move: nothing, end: nothing, cancel: nothing }) } : null,
  };
}

describe('a double click', () => {
  it('zooms in around the pointer with a transition, and out with shift', () => {
    const { doubleClick, viewport, clock, log } = setup({ minZoom: 0.1, maxZoom: 9 });
    // The container is at 100, 50 in the window.
    expect(doubleClick().defaultPrevented).toBe(true);
    expect(viewport().zoom).toBe(1);
    clock.advance(125);
    expect(viewport().zoom).toBeGreaterThan(1.1);
    expectClose(under(200, 100, viewport()), [200, 100]);
    clock.advance(125);
    expect(viewport()).toEqual({ x: -200, y: -100, zoom: 2 });
    expect([log[0], log.at(-1)]).toEqual(['moveStart', 'moveEnd']);
    clock.advance(600);
    doubleClick(paneTarget, { shiftKey: true });
    clock.advance(250);
    expect(viewport().zoom).toBe(1);
  });

  it.each([
    ['with zoomOnDoubleClick off', paneTarget, { zoomOnDoubleClick: false }],
    ['on a node that can be dragged', node('free'), {}],
    ['on an edge', edge, {}],
    ['in an area that does not pan', targetOf({ kind: 'pane' }, { boundaries: ['nopan'] }), {}],
  ])('does nothing %s', (_name, target, options) => {
    const { doubleClick, viewport, clock } = setup(options);
    expect(doubleClick(target).defaultPrevented).toBe(false);
    clock.advance(300);
    expect(viewport()).toEqual(start);
  });

  it('zooms on a node that cannot be dragged', () => {
    const { doubleClick, viewport, clock } = setup();
    doubleClick(node('fixed'));
    clock.advance(250);
    expect(viewport().zoom).toBe(2);
  });

  it('is one with a double tap, however the browser tells it', () => {
    const { touch, viewport, clock, doubleClick } = setup({ maxZoom: 9 });
    for (const pause of [100, 20]) {
      touch('down', 0, 200, 100);
      touch('up', 0, 200, 100);
      clock.advance(pause);
    }
    doubleClick();
    clock.advance(300);
    expect(viewport()).toEqual({ x: -200, y: -100, zoom: 2 });
  });

  it('comes from the pipeline', () => {
    const { driver, viewport, clock } = setup();
    for (let i = 0; i < 2; i++) {
      driver.down(at(5, 5));
      driver.up();
    }
    clock.advance(300);
    expect(viewport().zoom).toBe(2);
  });
});

describe('the activation keys', () => {
  const press = (flow: ReturnType<typeof setup>, key: string, modifiers: Partial<ModifierKeys> = {}): void => {
    flow.driver.hold(modifiers);
    flow.driver.key(key);
  };
  const tab: KeyCode = 'q';

  it('pan with the primary button, whatever the options say', () => {
    for (const options of [{ panOnDrag: false }, { selectionOnDrag: true, panOnDrag: [1] }]) {
      const flow = setup(options);
      flow.driver.drag(at(0, 0), at(20, 0));
      expect(flow.viewport().x).toBe(0);
      press(flow, 'Space');
      flow.driver.drag(at(0, 0), at(20, 0));
      expect(flow.viewport().x).toBe(20);
      flow.driver.key('Space', false);
      flow.driver.drag(at(0, 0), at(20, 0));
      expect(flow.viewport().x).toBe(20);
    }
  });

  it('pan with control held, when it is the pan key', () => {
    const flow = setup({ panActivationKeyCode: 'Control' });
    press(flow, 'Control', { control: true });
    flow.driver.drag(at(0, 0), at(20, 0));
    expect(flow.viewport().x).toBe(20);
  });

  it('make the wheel zoom that pans, and pan that zooms', () => {
    const zooming = setup({ panOnScroll: true, zoomActivationKeyCode: tab });
    press(zooming, tab);
    zooming.driver.wheel({ y: -100 });
    expect(zooming.viewport().zoom).toBeGreaterThan(1);
    const panning = setup();
    press(panning, 'Space');
    panning.driver.wheel({ y: 100 });
    expect(panning.viewport()).toMatchObject({ y: -50, zoom: 1 });
  });

  it('can be bound to other keys with withKeymap()', () => {
    const flow = setup({ panOnDrag: false }, ...provideWireloom(withKeymap({ h: 'pan' })));
    press(flow, 'h');
    flow.driver.drag(at(0, 0), at(20, 0));
    expect(flow.viewport().x).toBe(20);
  });
});

describe('(paneScroll)', () => {
  const switches = [true, false];
  const cases = switches.flatMap((zoomOnScroll) =>
    switches.flatMap((panOnScroll) =>
      switches.map((preventScrolling) => ({ zoomOnScroll, panOnScroll, preventScrolling })),
    ),
  );

  // What React Flow does: the wheel handler stops the event when it moves the viewport, else it reaches the pane.
  it.each(cases)('is sent when the wheel did not move the viewport: %j', (options) => {
    const { driver, log } = setup(options);
    driver.wheel({ y: -10 });
    const { zoomOnScroll, panOnScroll, preventScrolling } = options;
    const moves = panOnScroll || (zoomOnScroll && preventScrolling);
    expect([log.includes('paneScroll'), log.includes('moveStart')]).toEqual([!moves, moves]);
  });

  it('is sent at a zoom limit, and only for the pane', () => {
    const { driver, log } = setup({ maxZoom: 1 });
    driver.wheel({ y: -10 });
    expect(log).toEqual(['paneScroll']);
    driver.wheel({ y: -10 }, at(0, 0), node('free'));
    expect(log).toEqual(['paneScroll']);
  });
});

describe('a viewport the parent controls', () => {
  function controlled(answer: (proposed: Viewport) => Viewport | null) {
    const flow = setup({ controlled: true });
    const bound = signal<Viewport | undefined>({ x: 5, y: 5, zoom: 1 });
    flow.state.connect({ value: bound, write: () => undefined });
    flow.injector.get(FlowEvents).on('move', ({ viewport }) => {
      proposed.push(viewport);
      const next = answer(viewport);
      if (next) bound.set(next);
    });
    const proposed: Viewport[] = [];
    return { ...flow, bound, proposed };
  }

  it('does not move when the parent refuses, during a drag and after it', () => {
    const { driver, viewport, bound, proposed } = controlled(() => null);
    driver.down(at(0, 0));
    for (const x of [10, 20, 30]) {
      driver.move(at(x, 0));
      expect(viewport()).toBe(bound());
    }
    driver.up();
    // It is told where the viewport would be, as upstream.
    expect(proposed.map(({ x }) => x)).toEqual([15, 25, 35]);
    driver.drag(at(0, 0), at(10, 0), paneTarget, 1);
    expect(proposed.at(-1)).toEqual({ x: 15, y: 5, zoom: 1 });
    expect(viewport()).toEqual({ x: 5, y: 5, zoom: 1 });
  });

  it('is where the parent puts it when it alters the change', () => {
    const { driver, viewport } = controlled(({ x, zoom }) => ({ x: Math.min(x, 12), y: 0, zoom }));
    driver.down(at(0, 0));
    driver.move(at(30, 30));
    expect(viewport()).toEqual({ x: 12, y: 0, zoom: 1 });
    // From there on, so there is no way back to make up for.
    driver.move(at(25, 30));
    expect(viewport()).toEqual({ x: 7, y: 0, zoom: 1 });
    driver.up();
    expect(viewport()).toEqual({ x: 7, y: 0, zoom: 1 });
  });

  it('follows the pointer when the parent copies what it accepts', () => {
    const { driver, viewport } = controlled((proposed) => ({ ...proposed }));
    driver.drag(at(0, 0), at(30, 30));
    driver.wheel({ y: -100 }, at(30, 30));
    expect(viewport().zoom).toBeCloseTo(2 ** 0.2, 12);
    expectClose(under(30, 30, viewport()), [-5, -5]);
  });
});

it('goes on from where a program has put the viewport during a drag', () => {
  const { driver, state, viewport } = setup();
  driver.down(at(0, 0));
  driver.move(at(10, 0));
  void state.setViewport({ x: 100, y: 0, zoom: 1 });
  driver.move(at(15, 0));
  expect(viewport().x).toBe(105);
});

it('has forgotten the gesture when the flow ends', () => {
  const { driver, injector, clock, log } = setup({ panOnScroll: true });
  driver.wheel({ y: 10 });
  injector.get(PanZoom).reset();
  clock.advance(1000);
  expect(log).not.toContain('moveEnd');
  injector.get(PanZoom).cancel();
});
