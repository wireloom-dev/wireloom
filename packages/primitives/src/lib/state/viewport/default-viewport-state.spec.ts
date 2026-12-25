import {
  Component,
  computed,
  inject,
  runInInjectionContext,
  signal,
  type Injector,
  type WritableSignal,
} from '@angular/core';
import type { CoordinateExtent, Viewport } from '@wireloom/kernel';
import { ManualClock } from '../../clock';
import { FlowClock, FlowEvents, FlowMeasurer, FlowOptions, ViewportState } from '../../contracts';
import { WlFlow } from '../../flow';
import { provideFlow } from '../../scope';
import { createFlowInjector, provideFake, render, renderOnServer } from '../../testing-internal';
import type { FlowOptionSource } from '../../types';
import { DefaultViewportState } from './default-viewport-state';
import { injectOnViewportChange, injectViewport, injectViewportInitialized } from './index';

const start = { x: 0, y: 0, zoom: 1 };

interface Setup {
  readonly injector: Injector;
  readonly state: DefaultViewportState;
  readonly clock: ManualClock;
  /** `start`, `move` and `end`, with where the viewport is. */
  readonly log: string[];
}

function setup(options: FlowOptionSource = {}, container = { x: 0, y: 0 }): Setup {
  const clock = new ManualClock();
  const injector = createFlowInjector(
    { provide: FlowClock, useValue: clock },
    provideFake(FlowMeasurer, { containerRect: () => ({ ...container, width: 800, height: 600 }) }),
  );
  injector.get(FlowOptions).connect(options);
  const state = injector.get(ViewportState);
  if (!(state instanceof DefaultViewportState)) throw new Error('The state is not the one of the library.');
  state.setSize({ width: 800, height: 600 });
  const log: string[] = [];
  for (const name of ['moveStart', 'move', 'moveEnd'] as const) {
    injector.get(FlowEvents).on(name, ({ viewport: { x, y, zoom }, event }) => {
      log.push(`${name} ${[x, y, zoom].map((n) => Math.round(n * 100) / 100).join(',')} ${event?.type ?? 'none'}`);
    });
  }
  return { injector, state, clock, log };
}

/** What a promise has resolved with so far. */
function watch(promise: Promise<boolean>): { result: boolean | undefined } {
  const seen: { result: boolean | undefined } = { result: undefined };
  void promise.then((result) => {
    seen.result = result;
  });
  return seen;
}
const settled = (): Promise<void> => Promise.resolve();

describe('the first viewport', () => {
  it('is the default one, within the limits, and is not read again once the container has a size', () => {
    const defaultViewport = signal<Viewport | undefined>(undefined);
    const minZoom = signal(0.5);
    const { state, injector } = setup({ defaultViewport, minZoom });
    state.setSize({ width: 0, height: 0 });
    expect(state.viewport()).toEqual(start);
    // The inputs come after the flow has started.
    defaultViewport.set({ x: 10, y: 20, zoom: 0.1 });
    expect(state.viewport()).toEqual({ x: 10, y: 20, zoom: 0.5 });
    state.setSize({ width: 800, height: 600 });
    expect(state.viewport()).toEqual({ x: 10, y: 20, zoom: 0.5 });
    defaultViewport.set({ x: 99, y: 99, zoom: 1 });
    minZoom.set(1);
    expect(state.viewport()).toEqual({ x: 10, y: 20, zoom: 0.5 });
    expect(runInInjectionContext(injector, injectViewport)).toBe(state.viewport);
  });

  it('is initialized when the container has a size and the first fit is done', () => {
    const { state, injector } = setup({ fitView: signal(true) });
    const ready = runInInjectionContext(injector, injectViewportInitialized);
    expect(ready()).toBe(false);
    state.markInitialized();
    expect(ready()).toBe(true);
    state.setSize({ width: 0, height: 0 });
    expect(ready()).toBe(false);
    expect(setup().state.initialized()).toBe(true);
  });
});

describe('the size of the container', () => {
  it('is the one of the options until it is measured, and not after that', () => {
    const width = signal<number | undefined>(undefined);
    const { state } = setup({ width, height: signal(400) });
    state.setSize({ width: 0, height: 0 });
    // Half a size is none.
    expect(state.size()).toEqual({ width: 0, height: 0 });
    width.set(700);
    expect(state.size()).toEqual({ width: 700, height: 400 });
    state.setSize({ width: 300, height: 200 });
    width.set(900);
    expect(state.size()).toEqual({ width: 300, height: 200 });
    // The next flow of a provider starts anew.
    state.reset();
    expect(state.size()).toEqual({ width: 900, height: 400 });
  });

  /** What the parts of a flow see, in the order they ask. */
  let seen: string[];

  @Component({ selector: 'app-part', template: '{{ look() }}' })
  class Part {
    private readonly state = inject(ViewportState);
    constructor() {
      this.look();
    }
    protected look(): string {
      const { x, y } = this.state.viewport();
      const { width, height } = this.state.size();
      seen.push([width, height, x, y].join(' '));
      return '';
    }
  }

  // What belongs to the flow is made with the provider, so its effects would run before the flow has its inputs.
  @Component({
    selector: 'app-page',
    imports: [Part, WlFlow],
    providers: [provideFlow()],
    template: `<div wlFlow width="700" height="400" [defaultViewport]="{ x: 5, y: 6, zoom: 1 }"><app-part /></div>`,
  })
  class Page {}

  it('is there in the first pass, on the server and in the browser, with the viewport of the inputs', async () => {
    for (const start of [() => renderOnServer(Page), () => render(Page)]) {
      seen = [];
      await start();
      // While the elements are made the binding is not set yet. What is seen then does not stay.
      expect(seen.slice(0, 2)).toEqual(['700 400 0 0', '700 400 5 6']);
      expect(new Set(seen.slice(1))).toEqual(new Set(['700 400 5 6']));
    }
  });
});

describe('a bound viewport', () => {
  function bind(controlled = false): Setup & { bound: WritableSignal<Viewport | undefined>; written: Viewport[] } {
    const flow = setup({ controlled: signal(controlled) });
    const bound = signal<Viewport | undefined>({ x: 1, y: 2, zoom: 1 });
    const written: Viewport[] = [];
    flow.state.connect({ value: bound, write: (next) => written.push(next) });
    return { ...flow, bound, written };
  }

  it('is shown, and gets what the flow changes', () => {
    const { state, bound, written } = bind();
    expect(state.viewport()).toBe(bound());
    const next = { x: 5, y: 5, zoom: 1 };
    void state.setViewport(next);
    expect(written).toEqual([next]);
    // One-way binding: the flow keeps its change until the application passes another viewport.
    expect(state.viewport()).toBe(next);
    bound.set({ x: 7, y: 7, zoom: 1 });
    expect(state.viewport()).toEqual({ x: 7, y: 7, zoom: 1 });
  });

  it('stays where the parent has put it when the flow is controlled', async () => {
    const { state, bound, written, clock, log } = bind(true);
    void state.setViewport({ x: 5, y: 5, zoom: 1 });
    state.beginMovement(null).update({ x: 6, y: 6, zoom: 1 }, null);
    expect(state.viewport()).toBe(bound());
    // What it would be is a proposal, as upstream's `onViewportChange`.
    expect(written).toEqual([
      { x: 5, y: 5, zoom: 1 },
      { x: 6, y: 6, zoom: 1 },
    ]);
    expect(log).toContain('move 6,6,1 none');
    const animated = watch(state.setViewport({ x: 100, y: 0, zoom: 1 }, { duration: 32 }));
    clock.advance(32);
    await settled();
    expect(animated.result).toBe(true);
    expect(log.at(-1)).toBe('move 100,0,1 none');
    expect(state.viewport()).toEqual({ x: 1, y: 2, zoom: 1 });
    // Without a viewport there is nothing to control.
    bound.set(undefined);
    void state.setViewport({ x: 8, y: 8, zoom: 1 });
    expect(state.viewport()).toEqual({ x: 8, y: 8, zoom: 1 });
  });

  it('ends a transition when the application passes another one, but not when it echoes it', async () => {
    const { state, bound, clock, written } = bind();
    const animated = watch(state.setViewport({ x: 100, y: 0, zoom: 1 }, { duration: 160, interpolate: 'linear' }));
    clock.advance(48);
    bound.set({ ...(written.at(-1) ?? start) });
    clock.advance(16);
    await settled();
    expect(animated.result).toBeUndefined();
    bound.set({ x: -5, y: 0, zoom: 1 });
    clock.advance(16);
    await settled();
    expect(animated.result).toBe(false);
    expect(state.viewport()).toEqual({ x: -5, y: 0, zoom: 1 });
    expect(clock.scheduled).toBe(0);
  });

  it('shows with the start of a movement what the start already changes', () => {
    const { state, written, log } = bind();
    const movement = state.beginMovement(null, { x: 3, y: 3, zoom: 1 });
    expect(state.viewport()).toEqual({ x: 3, y: 3, zoom: 1 });
    movement.update({ x: 4, y: 4, zoom: 1 }, null);
    movement.end(null);
    expect(written.map(({ x }) => x)).toEqual([3, 4]);
    expect(log).toEqual(['moveStart 3,3,1 none', 'move 4,4,1 none', 'moveEnd 4,4,1 none']);
  });

  it('is followed by the source that is connected', () => {
    const { state, bound } = bind();
    const other = { value: signal(start), write: () => undefined };
    const end = state.connect({ value: bound, write: () => undefined });
    state.connect(other);
    end();
    expect(state.viewport()).toBe(start);
  });
});

describe('moves by the program', () => {
  it('zooms around the centre, by the factors of upstream and within the limits', async () => {
    const { state } = setup();
    expect(await state.zoomBy(1.2)).toBe(true);
    expect(state.viewport()).toEqual({ x: -80, y: -60, zoom: 1.2 });
    await state.zoomBy(1 / 1.2);
    expect(state.viewport().zoom).toBeCloseTo(1, 12);
    await state.zoomTo(10);
    expect(state.viewport().zoom).toBe(2);
    await state.zoomTo(0.01);
    expect(state.viewport().zoom).toBe(0.5);
    // As upstream, a program may leave them.
    await state.setViewport({ x: 0, y: 0, zoom: 7 });
    expect(state.viewport().zoom).toBe(7);
  });

  it('pans within the translate extent and says how far', () => {
    const translateExtent: CoordinateExtent = [
      [-100, -100],
      [900, 700],
    ];
    const { state, log } = setup({ translateExtent: signal(translateExtent) });
    expect(state.panBy({ x: 60, y: -10 })).toEqual({ x: 60, y: -10 });
    expect(state.panBy({ x: 60, y: 0 })).toEqual({ x: 40, y: 0 });
    log.length = 0;
    expect(state.panBy({ x: 60, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(log).toEqual([]);
  });

  it('tells the three phases, once for movements that overlap', () => {
    const { state, log } = setup();
    void state.setViewport({ x: 1, y: 0, zoom: 1 });
    expect(log).toEqual(['moveStart 0,0,1 none', 'move 1,0,1 none', 'moveEnd 1,0,1 none']);
    log.length = 0;
    const event = new MouseEvent('mousemove');
    const drag = state.beginMovement(event);
    drag.update({ x: 2, y: 0, zoom: 1 }, event);
    state.panBy({ x: 3, y: 0 });
    drag.end(event);
    drag.end(event);
    drag.update({ x: 9, y: 9, zoom: 1 }, event);
    expect(log).toEqual([
      'moveStart 1,0,1 mousemove',
      'move 2,0,1 mousemove',
      'move 5,0,1 none',
      'moveEnd 5,0,1 mousemove',
    ]);
  });

  it('shows a point in the centre, at the largest zoom unless told otherwise', async () => {
    const { state, clock, log } = setup({ maxZoom: signal(3) });
    expect(await state.setCenter(100, 50, { zoom: 2 })).toBe(true);
    expect(state.viewport()).toEqual({ x: 200, y: 200, zoom: 2 });
    void state.setCenter(100, 50);
    expect(state.viewport()).toEqual({ x: 100, y: 150, zoom: 3 });
    // As upstream, the limits are for the user.
    void state.setCenter(0, 0, { zoom: 9 });
    expect(state.viewport()).toEqual({ x: 400, y: 300, zoom: 9 });
    log.length = 0;
    const animated = watch(state.setCenter(0, 0, { zoom: 1, duration: 100 }));
    clock.advance(50);
    await settled();
    expect(animated.result).toBeUndefined();
    clock.advance(50);
    await settled();
    expect(animated.result).toBe(true);
    expect(state.viewport()).toEqual({ x: 400, y: 300, zoom: 1 });
    expect([log[0]?.split(' ')[0], log.at(-1)]).toEqual(['moveStart', 'moveEnd 400,300,1 none']);
  });

  it('shows a rectangle, with the padding of upstream and within the limits', async () => {
    const { state } = setup({ minZoom: signal(0.5), maxZoom: signal(2) });
    const bounds = { x: 100, y: 100, width: 1000, height: 100 };
    expect(await state.fitBounds(bounds)).toBe(true);
    // 5% of 800 pixels are free on each side.
    expect(state.viewport().zoom).toBeCloseTo(0.72, 10);
    expect(state.viewport().x).toBeCloseTo(400 - 600 * 0.72, 10);
    expect(state.viewport().y).toBeCloseTo(300 - 150 * 0.72, 10);
    void state.fitBounds(bounds, { padding: 0 });
    expect(state.viewport()).toEqual({ x: -80, y: 180, zoom: 0.8 });
    void state.fitBounds({ ...bounds, width: 1 });
    expect(state.viewport().zoom).toBe(2);
    void state.fitBounds({ ...bounds, width: 1e5 });
    expect(state.viewport().zoom).toBe(0.5);
    const interrupted = watch(state.fitBounds(bounds, { duration: 100 }));
    state.stop();
    await settled();
    expect(interrupted.result).toBe(false);
  });

  it('shows no point and no rectangle before the container has a size', async () => {
    const { state, log } = setup();
    state.setSize({ width: 0, height: 0 });
    expect(await state.setCenter(1, 1)).toBe(false);
    expect(await state.fitBounds({ x: 0, y: 0, width: 1, height: 1 })).toBe(false);
    expect(log).toEqual([]);
  });
});

describe('transitions', () => {
  it('run on the clock and resolve with true at the end', async () => {
    const { state, clock, log } = setup();
    const animated = watch(
      state.setViewport({ x: 300, y: 0, zoom: 1 }, { duration: 300, interpolate: 'linear', ease: (t) => t }),
    );
    expect(log).toEqual([]);
    clock.advance(150);
    expect(state.viewport().x).toBeCloseTo(150, 9);
    await settled();
    expect(animated.result).toBeUndefined();
    clock.advance(150);
    expect(state.viewport()).toEqual({ x: 300, y: 0, zoom: 1 });
    await settled();
    expect(animated.result).toBe(true);
    expect(clock.scheduled).toBe(0);
    expect([log[0], log.at(-1)]).toEqual(['moveStart 0,0,1 none', 'moveEnd 300,0,1 none']);
  });

  it('are a jump for who asks for less motion', async () => {
    const matchMedia = vi.fn((query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    vi.stubGlobal('matchMedia', matchMedia);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const { state, clock, log } = setup();
    expect(await state.setViewport({ x: 300, y: 0, zoom: 1 }, { duration: 300 })).toBe(true);
    expect(state.viewport()).toEqual({ x: 300, y: 0, zoom: 1 });
    expect(clock.scheduled).toBe(0);
    expect(log).toEqual(['moveStart 0,0,1 none', 'move 300,0,1 none', 'moveEnd 300,0,1 none']);
    matchMedia.mockReturnValue({ matches: false });
    void state.setViewport({ x: 0, y: 0, zoom: 1 }, { duration: 300 });
    expect(clock.scheduled).toBe(1);
  });

  it.each([
    ['another call', (state: ViewportState) => void state.setViewport({ x: 1, y: 1, zoom: 1 })],
    ['a gesture', (state: ViewportState) => void state.beginMovement(null)],
    [
      'stop()',
      (state: ViewportState) => {
        state.stop();
      },
    ],
  ])('resolve with false when they are interrupted by %s', async (_name, interrupt) => {
    const { state, clock } = setup();
    const running = watch(state.zoomTo(2, { duration: 300 }));
    clock.advance(100);
    interrupt(state);
    const cancelled = watch(state.zoomTo(1, { duration: 300 }));
    interrupt(state);
    await settled();
    expect([running.result, cancelled.result]).toEqual([false, false]);
    const { viewport } = state;
    const now = viewport();
    clock.advance(500);
    expect(viewport()).toBe(now);
  });

  it('replace each other with the next frame', async () => {
    const { state, clock } = setup();
    const first = watch(state.zoomBy(1.2, { duration: 100 }));
    const never = watch(state.zoomBy(1.2, { duration: 100 }));
    await settled();
    expect(first.result).toBe(false);
    clock.advance(50);
    const zoom = state.viewport().zoom;
    const last = watch(state.zoomBy(1.2, { duration: 100 }));
    await settled();
    expect(never.result).toBeUndefined();
    clock.advance(100);
    await settled();
    expect([never.result, last.result]).toEqual([false, true]);
    // It starts from where the one before had come by that frame.
    expect(state.viewport().zoom).toBeGreaterThan(zoom * 1.2);
    expect(state.viewport().zoom).toBeLessThan(1.44);
  });

  it('may be ended by what they tell', async () => {
    const { state, clock, injector } = setup();
    const events = injector.get(FlowEvents);
    const end = events.on('moveStart', () => {
      state.stop();
    });
    const atStart = watch(state.zoomTo(2, { duration: 100 }));
    clock.advance(16);
    end();
    events.on('move', () => {
      state.stop();
    });
    const whileMoving = watch(state.zoomTo(2, { duration: 16 }));
    clock.advance(16);
    await settled();
    expect([atStart.result, whileMoving.result]).toEqual([false, false]);
    expect(clock.scheduled).toBe(0);
  });
});

describe('coordinates', () => {
  it('converts between the window and the flow, as upstream', () => {
    const { state } = setup({}, { x: 100, y: 50 });
    void state.setViewport({ x: 20, y: 10, zoom: 2 });
    // In the same task the new viewport counts.
    expect(state.screenToFlowPosition({ x: 220, y: 160 })).toEqual({ x: 50, y: 50 });
    expect(state.flowToScreenPosition({ x: 50, y: 50 })).toEqual({ x: 220, y: 160 });
    expect(state.screenToFlowPosition({ x: 233, y: 160 }, { snapToGrid: true })).toEqual({ x: 60, y: 45 });
    expect(state.screenToFlowPosition({ x: 233, y: 160 }, { snapToGrid: true, snapGrid: [50, 50] })).toEqual({
      x: 50,
      y: 50,
    });
  });

  it('snaps with the options of the flow unless told otherwise', () => {
    const { state } = setup({ snapToGrid: signal(true), snapGrid: signal([10, 10]) });
    expect(state.screenToFlowPosition({ x: 14, y: 16 })).toEqual({ x: 10, y: 20 });
    expect(state.screenToFlowPosition({ x: 14, y: 16 }, { snapToGrid: false })).toEqual({ x: 14, y: 16 });
  });

  it('returns the point as it is while there is no element', () => {
    const state = createFlowInjector().get(ViewportState);
    expect(state.screenToFlowPosition({ x: 1, y: 2 })).toEqual({ x: 1, y: 2 });
    expect(state.flowToScreenPosition({ x: 1, y: 2 })).toEqual({ x: 1, y: 2 });
  });
});

it('writes the transform to the element in the same call', () => {
  const { state } = setup();
  const element = document.createElement('div');
  const end = state.attachElement(element);
  void state.setViewport({ x: 3, y: 4.5, zoom: 1.5 });
  expect(element.style.transform).toBe('translate(3px, 4.5px) scale(1.5)');
  end();
  void state.setViewport(start);
  expect(element.style.transform).toBe('translate(3px, 4.5px) scale(1.5)');
});

it('is one signal: a value is computed again once per change', () => {
  const { state } = setup();
  let runs = 0;
  const zoom = computed(() => {
    runs += 1;
    return state.viewport().zoom;
  });
  zoom();
  state.panBy({ x: 1, y: 0 });
  zoom();
  zoom();
  expect(runs).toBe(2);
});

it('starts anew for the next flow, and nobody hears of the end', async () => {
  const { state, clock, log } = setup({ defaultViewport: signal({ x: 5, y: 5, zoom: 1 }), fitView: signal(true) });
  state.markInitialized();
  const animated = watch(state.setViewport({ x: 9, y: 9, zoom: 1 }, { duration: 100 }));
  clock.advance(50);
  const drag = state.beginMovement(null);
  log.length = 0;
  state.reset();
  drag.end(null);
  await settled();
  expect(animated.result).toBe(false);
  expect(log).toEqual([]);
  expect([state.viewport(), state.size(), state.initialized()]).toEqual([
    { x: 5, y: 5, zoom: 1 },
    { width: 0, height: 0 },
    false,
  ]);
  void state.setViewport(start);
  expect(log.at(-1)).toBe('moveEnd 0,0,1 none');
});

it('does not interpolate a double click in the way the last flow has asked for', () => {
  const halfway = (before: (state: DefaultViewportState) => void): Viewport => {
    const { state, clock } = setup();
    before(state);
    state.setSize({ width: 800, height: 600 });
    const event = new MouseEvent('dblclick');
    void state.setViewport({ x: -900, y: -700, zoom: 2 }, { duration: 160, event });
    clock.advance(80);
    return state.viewport();
  };
  const linear = (state: DefaultViewportState): void => {
    void state.setViewport(start, { interpolate: 'linear' });
  };
  const usual = halfway(() => undefined);
  expect(halfway(linear)).not.toEqual(usual);
  expect(
    halfway((state) => {
      linear(state);
      state.reset();
    }),
  ).toEqual(usual);
});

it('tells the handlers of a child until the child ends', () => {
  const { injector, state } = setup();
  const calls: string[] = [];
  runInInjectionContext(injector, () => {
    injectOnViewportChange({
      onStart: ({ x }) => calls.push(`start ${x.toString()}`),
      onChange: ({ x }) => calls.push(`change ${x.toString()}`),
      onEnd: ({ x }) => calls.push(`end ${x.toString()}`),
    });
    injectOnViewportChange({});
  });
  state.panBy({ x: 3, y: 0 });
  expect(calls).toEqual(['start 0', 'change 3', 'end 3']);
});
