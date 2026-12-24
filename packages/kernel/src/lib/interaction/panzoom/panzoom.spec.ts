import { describe, expect, it } from 'vitest';

import {
  defaults,
  PanOnScrollMode,
  type ModifierKeys,
  type PointerSample,
  type SampleTarget,
  type Viewport,
  type WheelSample,
} from '../../model/index.js';
import { constrain } from '../../viewport/index.js';
import {
  panZoomSession,
  type PanZoomEffect,
  type PanZoomEvent,
  type PanZoomInput,
  type PanZoomOptions,
  type PanZoomState,
} from './index.js';

const size = { width: 800, height: 600 };
const defaultOptions: PanZoomOptions = {
  panOnDrag: true,
  panOnScroll: false,
  zoomOnScroll: true,
  zoomOnPinch: true,
  zoomOnDoubleClick: true,
  preventScrolling: true,
  selectionKeyPressed: false,
  panActivationKeyPressed: false,
  zoomActivationKeyPressed: false,
  userSelectionActive: false,
  connectionInProgress: false,
  minZoom: defaults.minZoom,
  maxZoom: defaults.maxZoom,
  translateExtent: defaults.translateExtent,
  panOnScrollMode: defaults.panOnScrollMode,
  panOnScrollSpeed: defaults.panOnScrollSpeed,
  paneDragThreshold: defaults.paneDragThreshold,
  isMac: false,
};

type Given = { button?: number; time?: number; target?: SampleTarget; keys?: Partial<ModifierKeys> };
type Input = PanZoomInput extends infer Each ? (Each extends unknown ? Omit<Each, 'previous'> : never) : never;

const base = (x: number, y: number, { time = 0, target = {}, keys = {} }: Given) => ({
  client: { x: x + 7, y: y + 9 },
  container: { x, y },
  flow: { x: Number.NaN, y: Number.NaN },
  modifiers: { shift: false, control: false, alt: false, meta: false, ...keys },
  time,
  target,
});
const mouse = (x: number, y: number, given: Given = {}): PointerSample => ({
  ...base(x, y, given),
  kind: 'pointer',
  pointerId: 1,
  pointerType: 'mouse',
  button: given.button ?? 0,
  buttons: 1,
});
const finger = (id: number, x: number, y: number, given: Given = {}): PointerSample => ({
  ...mouse(x, y, given),
  pointerId: 10 + id,
  pointerType: 'touch',
});
const wheel = (deltaY: number, given: Given & { at?: [number, number]; deltaX?: number } = {}): WheelSample => ({
  ...base(...(given.at ?? [400, 300]), given),
  kind: 'wheel',
  deltaX: given.deltaX ?? 0,
  deltaY,
  deltaMode: 0,
});

/** A runtime without a clock: it shows the viewports and keeps the last effects. */
function flow(given: Partial<PanZoomOptions> = {}, initial: Viewport = { x: 0, y: 0, zoom: 1 }) {
  const self = {
    options: { ...defaultOptions, ...given },
    viewport: initial,
    state: null as PanZoomState | null,
    effects: [] as readonly PanZoomEffect[],
    context: () => ({ viewport: self.viewport, options: self.options, geometry: { size } }),
    apply: (step: ReturnType<typeof panZoomSession.start>) => {
      self.effects = step?.effects ?? [];
      if (step) self.state = step.state;
      for (const effect of self.effects) {
        if (effect.type === 'viewport' && !effect.duration) self.viewport = effect.viewport;
      }
      return step;
    },
    start: (input: Input) => self.apply(panZoomSession.start({ ...input, previous: self.state }, self.context())),
    down: (sample: PointerSample) => self.start({ type: 'press', sample }),
    turn: (sample: WheelSample) => self.start({ type: 'wheel', sample }),
    move: (sample: PointerSample) => self.apply(panZoomSession.move(running(), sample, self.context())),
    up: (sample: PointerSample) => self.apply(panZoomSession.end(running(), sample, self.context())),
    tick: (time: number) =>
      self.apply(panZoomSession.tick(running(), { time, viewportDelta: { x: 0, y: 0 } }, self.context())),
    cancel: () => self.apply(panZoomSession.cancel(running(), self.context())),
    events: () => self.effects.filter((effect): effect is PanZoomEvent => effect.type === 'event'),
    names: () => self.events().map(({ name }) => name),
    types: () => self.effects.map(({ type }) => type),
  };
  const running = (): PanZoomState => {
    if (!self.state) throw new Error('nothing has started');
    return self.state;
  };
  return self;
}

describe('drag pan', () => {
  it('begins further than the threshold from the press, with the whole distance', () => {
    const pane = flow({ paneDragThreshold: 5 });
    const press = mouse(100, 100);
    pane.down(press);
    expect(pane.state?.status).toBe('pending');
    pane.move(mouse(103, 104));
    expect(pane.effects).toEqual([]);
    expect(pane.viewport).toEqual({ x: 0, y: 0, zoom: 1 });

    const crossing = mouse(104, 104);
    pane.move(crossing);
    expect(pane.state?.status).toBe('active');
    expect(pane.effects).toEqual([
      { type: 'event', name: 'moveStart', detail: { x: 0, y: 0, zoom: 1 }, sample: crossing },
      { type: 'event', name: 'paneDragging', detail: true, sample: crossing },
      { type: 'viewport', viewport: { x: 4, y: 4, zoom: 1 } },
      { type: 'event', name: 'move', detail: { x: 4, y: 4, zoom: 1 }, sample: crossing },
    ]);
    pane.move(mouse(110, 90));
    expect(pane.names()).toEqual(['move']);

    const release = mouse(110, 90);
    pane.up(release);
    expect(pane.state?.status).toBe('ended');
    expect(pane.effects).toEqual([
      { type: 'event', name: 'paneDragging', detail: false, sample: release },
      { type: 'event', name: 'moveEnd', detail: { x: 10, y: -10, zoom: 1 }, sample: release },
    ]);
  });

  it('reports a press that stays below the threshold as a click', () => {
    const pane = flow({ paneDragThreshold: 5 });
    pane.down(mouse(100, 100));
    pane.move(mouse(103, 103));
    const release = mouse(103, 103);
    pane.up(release);
    expect(pane.effects).toEqual([{ type: 'event', name: 'click', detail: null, sample: release }]);
  });

  it.each([0, -1])(
    'pans from the press with a threshold of %s, and a press that did not move is still a click',
    (paneDragThreshold) => {
      const pane = flow({ paneDragThreshold });
      pane.down(mouse(100, 100));
      expect(pane.names()).toEqual(['moveStart', 'paneDragging']);
      pane.up(mouse(100, 100));
      expect(pane.names()).toEqual(['click', 'paneDragging', 'moveEnd']);

      pane.down(mouse(100, 100));
      pane.move(mouse(101, 100));
      expect(pane.names()).toEqual(['move']);
      pane.up(mouse(101, 100));
      expect(pane.names()).toEqual(['paneDragging', 'moveEnd']);
    },
  );

  it.each([
    [true, [0, 1]],
    [[2], [2]],
    [
      [0, 2],
      [0, 2],
    ],
    [false, []],
  ] as [PanZoomOptions['panOnDrag'], number[]][])('with panOnDrag %j the buttons %j pan', (panOnDrag, buttons) => {
    expect([0, 1, 2].filter((button) => flow({ panOnDrag }).down(mouse(1, 1, { button })))).toEqual(buttons);
  });

  it('pans with the control key only while the pan activation key is active', () => {
    const press = mouse(1, 1, { keys: { control: true } });
    expect(flow().down(press)).toBeNull();
    expect(flow({ panActivationKeyPressed: true }).down(press)).not.toBeNull();
  });

  it('reports a press of the right button that did not pan as a context menu', () => {
    const pane = flow({ panOnDrag: [2] });
    const at = { button: 2 };
    pane.down(mouse(1, 1, at));
    pane.up(mouse(1, 1, at));
    expect(pane.names()).toEqual(['paneContextMenu']);
    pane.down(mouse(1, 1, at));
    pane.move(mouse(9, 9, at));
    pane.up(mouse(9, 9, at));
    expect(pane.names()).toEqual(['paneDragging', 'moveEnd']);
  });

  it('prevents only the press of the middle button, which is no click', () => {
    const pane = flow();
    pane.down(mouse(1, 1));
    expect(pane.types()).toEqual(['viewport']);
    pane.up(mouse(1, 1));
    pane.down(mouse(1, 1, { button: 1 }));
    expect(pane.types()).toEqual(['preventDefault', 'viewport']);
    pane.up(mouse(1, 1, { button: 1 }));
    expect(pane.effects).toEqual([]);
  });

  it.each([{ nodeId: '1' }, { edgeId: '1' }])('pans with the middle button over %j that opts out', (part) => {
    const target = { ...part, noPan: true };
    expect(flow().down(mouse(1, 1, { button: 1, target }))).not.toBeNull();
    expect(flow().down(mouse(1, 1, { target }))).toBeNull();
  });

  it('pans with the middle button over the box around the selected nodes', () => {
    const sample = mouse(1, 1, { button: 1, target: { noPan: true } });
    expect(flow().start({ type: 'press', sample, onNodesSelection: true })).not.toBeNull();
    expect(flow().start({ type: 'press', sample })).toBeNull();
  });

  it('ends a transition at the press, before anything moves', () => {
    const viewport = { x: 3, y: 4, zoom: 1.5 };
    const pane = flow({}, viewport);
    pane.down(mouse(1, 1));
    expect(pane.effects).toEqual([{ type: 'viewport', viewport, interrupt: true }]);
  });

  it('takes hold of the pane anew when something else moved the viewport', () => {
    const pane = flow();
    pane.down(mouse(100, 100));
    pane.move(mouse(110, 100));
    pane.viewport = { x: 500, y: 0, zoom: 2 };
    pane.move(mouse(130, 100));
    expect(pane.viewport).toEqual({ x: 520, y: 0, zoom: 2 });
  });

  it('keeps a zoom outside the limits that a program has set', () => {
    const pane = flow({}, { x: 0, y: 0, zoom: 5 });
    pane.down(mouse(0, 0));
    pane.move(mouse(10, 20));
    expect(pane.viewport).toEqual({ x: 10, y: 20, zoom: 5 });
  });

  it('ignores pointers it does not have, and starts over when a release was lost', () => {
    const pane = flow();
    pane.down(mouse(0, 0));
    const before = pane.state;
    pane.move({ ...mouse(50, 50), pointerId: 9 });
    pane.up({ ...mouse(50, 50), pointerId: 9 });
    expect(pane.state).toEqual(before);
    expect(pane.effects).toEqual([]);

    pane.down(mouse(200, 200));
    pane.move(mouse(210, 200));
    expect(pane.viewport.x).toBe(10);
    pane.up(mouse(210, 200));
    pane.move(mouse(300, 300));
    expect(pane.effects).toEqual([]);
  });

  it('declines a finger during a mouse press, and the mouse press browsers send after a touch', () => {
    const pane = flow();
    pane.down(mouse(0, 0));
    expect(pane.down(finger(1, 0, 0))).toBeNull();
    pane.up(mouse(0, 0));
    pane.down(finger(1, 0, 0, { time: 1000 }));
    pane.up(finger(1, 0, 0, { time: 1010 }));
    expect(pane.down(mouse(0, 0, { time: 1509 }))).toBeNull();
    expect(pane.down(mouse(0, 0, { time: 1510 }))).not.toBeNull();
  });
});

describe('wheel', () => {
  it('zooms around the pointer and prevents the page from scrolling', () => {
    const pane = flow();
    const sample = wheel(-500, { at: [200, 100] });
    pane.turn(sample);
    const viewport = { x: -200, y: -100, zoom: 2 };
    expect(pane.effects).toEqual([
      { type: 'preventDefault' },
      { type: 'event', name: 'moveStart', detail: { x: 0, y: 0, zoom: 1 }, sample },
      { type: 'viewport', viewport, interrupt: true },
      { type: 'event', name: 'move', detail: viewport, sample },
      { type: 'wake', delay: 150 },
    ]);
  });

  it.each([
    [PanOnScrollMode.Free, false, false, -15, -25],
    [PanOnScrollMode.Vertical, false, false, 0, -25],
    [PanOnScrollMode.Horizontal, false, false, -15, 0],
    [PanOnScrollMode.Free, true, false, -25, 0],
    [PanOnScrollMode.Horizontal, true, false, -25, 0],
    [PanOnScrollMode.Vertical, true, false, 0, -25],
    [PanOnScrollMode.Free, true, true, -15, -25],
  ])('pans on scroll in %s mode, shift %s, macOS %s', (panOnScrollMode, shift, isMac, x, y) => {
    const pane = flow({ panOnScroll: true, panOnScrollMode, isMac }, { x: 0, y: 0, zoom: 2 });
    pane.turn(wheel(50, { deltaX: 30, keys: { shift } }));
    expect(pane.viewport.x).toBeCloseTo(x, 10);
    expect(pane.viewport.y).toBeCloseTo(y, 10);
    expect(pane.viewport.zoom).toBe(2);
  });

  it('pans while the pan key is held, and zooms while the zoom key is held', () => {
    const pan = flow({ panActivationKeyPressed: true });
    pan.turn(wheel(10));
    expect(pan.viewport).toEqual({ x: 0, y: -5, zoom: 1 });
    const zoom = flow({ panOnScroll: true, zoomActivationKeyPressed: true });
    zoom.turn(wheel(-500));
    expect(zoom.viewport.zoom).toBe(2);
  });

  it('zooms for the pinch of a trackpad while pan on scroll is on, unless zoomOnPinch is off', () => {
    const pinch = wheel(-500, { keys: { control: true } });
    const zooms = flow({ panOnScroll: true });
    zooms.turn(pinch);
    expect(zooms.viewport).toEqual({ x: -400, y: -300, zoom: 2 });
    expect(zooms.names()).toEqual(['moveStart', 'move']);
    const pans = flow({ panOnScroll: true, zoomOnPinch: false });
    pans.turn(pinch);
    expect(pans.viewport).toEqual({ x: 0, y: 250, zoom: 1 });
  });

  it('ends 150 ms after the last sample, by a tick', () => {
    const pane = flow({ panOnScroll: true });
    pane.turn(wheel(10, { time: 1000 }));
    expect(pane.names()).toEqual(['moveStart']);
    const last = wheel(10, { time: 1100 });
    pane.turn(last);
    expect(pane.names()).toEqual(['move']);
    pane.tick(1150);
    expect(pane.effects).toEqual([{ type: 'wake', delay: 100 }]);
    pane.tick(1250);
    expect(pane.effects).toEqual([{ type: 'event', name: 'moveEnd', detail: pane.viewport, sample: last }]);
    expect(pane.state?.status).toBe('ended');
    pane.tick(1300);
    expect(pane.effects).toEqual([]);
  });

  it('starts nothing at a zoom limit, and the page stays still', () => {
    const pane = flow({}, { x: 0, y: 0, zoom: 2 });
    pane.turn(wheel(-100));
    expect(pane.effects).toEqual([{ type: 'preventDefault' }]);
    expect(pane.state?.status).toBe('ended');
  });

  it('leaves the event alone or only prevents it, as the rules say', () => {
    expect(flow({ preventScrolling: false }).turn(wheel(10))).toBeNull();
    expect(flow().turn(wheel(10, { target: { noWheel: true } }))).toBeNull();
    const pane = flow({ zoomOnScroll: false });
    pane.turn(wheel(10));
    expect(pane.effects).toEqual([{ type: 'preventDefault' }]);
  });

  it('is one movement with a drag, which ends when both have', () => {
    const pane = flow();
    pane.down(mouse(100, 100));
    pane.move(mouse(120, 100, { time: 10 }));
    pane.turn(wheel(-50, { time: 20 }));
    expect(pane.names()).toEqual(['move']);
    pane.up(mouse(120, 100, { time: 30 }));
    expect(pane.names()).toEqual(['paneDragging']);
    expect(pane.effects.at(-1)).toEqual({ type: 'wake', delay: 140 });
    expect(pane.state?.status).toBe('active');
    pane.tick(170);
    expect(pane.names()).toEqual(['moveEnd']);
  });

  it('lets a press take over from it, and still ends in its own time', () => {
    const pane = flow();
    pane.turn(wheel(-50, { time: 0 }));
    pane.down(mouse(0, 0, { time: 100 }));
    expect(pane.effects.at(-1)).toEqual({ type: 'wake', delay: 50 });
    pane.tick(150);
    expect(pane.effects).toEqual([]);
    pane.up(mouse(0, 0, { time: 200 }));
    expect(pane.names()).toEqual(['click', 'moveEnd']);
  });

  it('zooms while a finger is down without taking its place', () => {
    const pane = flow();
    pane.down(finger(1, 100, 100));
    pane.turn(wheel(-500, { at: [400, 300] }));
    expect(pane.viewport).toEqual({ x: -400, y: -300, zoom: 2 });
    pane.move(finger(1, 110, 100));
    expect(pane.viewport).toEqual({ x: -390, y: -300, zoom: 2 });
  });
});

describe('pinch and double click', () => {
  it('zooms and pans with two fingers in one gesture', () => {
    const pane = flow();
    pane.down(finger(1, 100, 100));
    pane.down(finger(2, 200, 100));
    expect(pane.effects).toEqual([]);
    pane.move(finger(2, 250, 100));
    expect(pane.names()).toEqual(['moveStart', 'move']);
    pane.move(finger(1, 50, 100));
    expect(pane.names()).toEqual(['move']);
    // Twice as far apart, around the same middle.
    expect(pane.viewport).toEqual({ x: -150, y: -100, zoom: 2 });
    pane.move(finger(1, 60, 100));
    pane.move(finger(2, 260, 100));
    expect(pane.viewport).toEqual({ x: -140, y: -100, zoom: 2 });

    pane.up(finger(1, 60, 100));
    expect(pane.effects).toEqual([]);
    pane.move(finger(2, 270, 105));
    expect(pane.viewport).toEqual({ x: -130, y: -95, zoom: 2 });
    pane.up(finger(2, 270, 105));
    expect(pane.names()).toEqual(['moveEnd']);
  });

  it('keeps the zoom when both fingers hold the same point', () => {
    const pane = flow();
    pane.down(finger(1, 100, 100));
    pane.down(finger(2, 100, 100));
    pane.move(finger(2, 120, 100));
    expect(pane.viewport).toEqual({ x: 10, y: 0, zoom: 1 });
  });

  it('declines a third finger, and a second one without zoomOnPinch or during a connection', () => {
    const pane = flow();
    pane.down(finger(1, 0, 0));
    pane.options = { ...pane.options, connectionInProgress: true };
    expect(pane.down(finger(2, 9, 9))).toBeNull();
    pane.options = { ...pane.options, connectionInProgress: false, zoomOnPinch: false };
    pane.down(finger(2, 9, 9));
    expect(pane.effects).toEqual([{ type: 'preventDefault' }]);
    expect(pane.state?.pointers).toHaveLength(1);
    pane.options = defaultOptions;
    pane.down(finger(2, 9, 9));
    expect(pane.state?.pointers).toHaveLength(2);
    expect(pane.down(finger(3, 5, 5))).toBeNull();
  });

  it('is no click when two fingers came down and went up', () => {
    const pane = flow();
    pane.down(finger(1, 0, 0));
    pane.down(finger(2, 50, 50));
    pane.up(finger(2, 50, 50));
    pane.up(finger(1, 0, 0));
    expect(pane.effects).toEqual([]);
  });

  it.each([
    [false, { x: -200, y: -150, zoom: 2 }],
    [true, { x: 100, y: 75, zoom: 0.5 }],
  ])('asks for a transition on a double click, shift %s, and starts no timer', (shift, viewport) => {
    const pane = flow();
    const { container, modifiers, target, time } = mouse(200, 150, { keys: { shift } });
    pane.start({ type: 'doubleClick', sample: { container, modifiers, target, time } });
    expect(pane.effects).toEqual([
      { type: 'preventDefault' },
      { type: 'viewport', viewport, duration: 250, point: { x: 200, y: 150 } },
    ]);
    expect(pane.state?.status).toBe('ended');
  });

  it('declines a double click when it is off', () => {
    expect(flow({ zoomOnDoubleClick: false }).start({ type: 'doubleClick', sample: mouse(1, 1) })).toBeNull();
  });

  const tap = (pane: ReturnType<typeof flow>, x: number, time: number) => {
    pane.down(finger(1, x, 0, { time }));
    pane.up(finger(1, x, 0, { time: time + 20 }));
    return pane.effects.some((effect) => effect.type === 'viewport' && effect.duration === 250);
  };

  it('zooms on a double tap: near each other, within 500 ms', () => {
    const pane = flow();
    expect(tap(pane, 100, 0)).toBe(false);
    expect(pane.names()).toEqual(['click']);
    expect(tap(pane, 109, 499)).toBe(true);
    expect(tap(pane, 100, 2000)).toBe(false);
    expect(tap(pane, 110, 2100)).toBe(false);
    expect(tap(pane, 100, 3000)).toBe(false);
    expect(tap(pane, 100, 3500)).toBe(false);
  });

  it('leaves a double tap alone when zooming by double click is off', () => {
    const pane = flow({ zoomOnDoubleClick: false });
    tap(pane, 100, 0);
    expect(tap(pane, 100, 100)).toBe(false);
  });
});

describe('effects', () => {
  it('has no dragging flag for a touch, and one for a pen', () => {
    const names = (sample: (x: number) => PointerSample) => {
      const pane = flow();
      pane.down(sample(0));
      pane.move(sample(50));
      return pane.names();
    };
    expect(names((x) => finger(1, x, 0))).toEqual(['moveStart', 'move']);
    expect(names((x) => ({ ...mouse(x, 0), pointerType: 'pen' }))).toEqual(['moveStart', 'paneDragging', 'move']);
  });

  it('cancels everything, keeps the viewport and names no sample', () => {
    const pane = flow();
    pane.down(mouse(0, 0));
    pane.move(mouse(10, 0));
    pane.turn(wheel(-10));
    const { viewport } = pane;
    pane.cancel();
    expect(pane.state?.status).toBe('cancelled');
    expect(pane.viewport).toBe(viewport);
    expect(pane.effects).toEqual([
      { type: 'event', name: 'paneDragging', detail: false, sample: null },
      { type: 'event', name: 'moveEnd', detail: viewport, sample: null },
    ]);
    pane.down(mouse(0, 0));
    pane.cancel();
    expect(pane.effects).toEqual([]);
  });

  it('is plain data, and the same samples give the same answer', () => {
    const run = () => {
      const pane = flow({ panOnScroll: true });
      const steps = [
        pane.down(mouse(0, 0)),
        pane.move(mouse(30, 40)),
        pane.turn(wheel(-20)),
        pane.up(mouse(30, 40)),
        pane.tick(150),
      ];
      expect(structuredClone(steps)).toEqual(steps);
      return steps;
    };
    expect(run()).toEqual(run());
  });
});

// The numbers of upstream's pane.spec.ts, which compares them with `toBe` and `toEqual`.
describe('exact numbers', () => {
  it.each([
    ['minZoom', 5000, 0.25],
    ['maxZoom', -5000, 4],
  ])('%s', (_name, delta, zoom) => {
    const pane = flow({ minZoom: 0.25, maxZoom: 4 });
    pane.turn(wheel(delta, { deltaX: delta }));
    expect(pane.viewport.zoom).toBe(zoom);
  });

  it('intialViewport', () => {
    const { minZoom, maxZoom, translateExtent } = defaults;
    const initial = { x: 1.23, y: 9.87, zoom: 1.234 };
    const pane = flow({}, constrain(initial, size, minZoom, maxZoom, translateExtent));
    pane.down(mouse(100, 100));
    pane.up(mouse(100, 100));
    expect(pane.viewport).toEqual({ x: 1.23, y: 9.87, zoom: 1.234 });
  });
});
