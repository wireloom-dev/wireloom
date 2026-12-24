/*
 * The gesture traces of the WP-015 spike, replayed through the session. `recorded-traces.json` holds
 * each trace with the viewport and the events of upstream's `XYPanZoom` (the pinned @xyflow/system 1.0.1)
 * after every step, recorded in Chromium with the page of the spike on a fake clock. Two traces were added
 * for the events: the right button and a threshold of 0.
 *
 * What the runtime does is done here in a few lines: it shows viewports, runs transitions and wakes the
 * session.
 */
import { describe, expect, it } from 'vitest';

import { defaults, type PointerSample, type Viewport, type WheelSample, type XYPosition } from '../../model/index.js';
import {
  constrain,
  createViewportTransition,
  scaleBy,
  scaleTo,
  type ViewportTransition,
  type ViewportTransitionOptions,
} from '../../viewport/index.js';
import {
  panZoomSession,
  type PanZoomEvent,
  type PanZoomInput,
  type PanZoomOptions,
  type PanZoomState,
} from './index.js';
import recorded from './recorded-traces.json' with { type: 'json' };

type Point = readonly [x: number, y: number];
type Animation = { duration?: number; interpolate?: 'smooth' | 'linear' };
type Step = { viewport: [x: number, y: number, zoom: number]; events?: string[] } & (
  | { wheel: readonly [x: number, y: number, dx: number, dy: number]; mode?: number; ctrl?: true; shift?: true }
  | { down: Point; button?: number }
  | { move: Point }
  | { up: Point }
  | { touch: 'start' | 'move' | 'end'; changed: [id: number, x: number, y: number][] }
  | { dbl: Point; shift?: true }
  | { wait: number }
  | ({ set: Viewport } & Animation)
  | ({ zoomTo: number } & Animation)
  | ({ zoomBy: number } & Animation)
);
type Trace = { name: string; options?: Partial<PanZoomOptions>; steps: Step[] };
const traces = recorded as unknown as Trace[];

const size = { width: 800, height: 600 };
const frame = 16;
const base: PanZoomOptions = {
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
  minZoom: 0.5,
  maxZoom: 2,
  translateExtent: defaults.translateExtent,
  panOnScrollMode: 'free',
  panOnScrollSpeed: 0.5,
  paneDragThreshold: 1,
  isMac: false,
};

type Running = { created: number; prepare: (from: Viewport) => ViewportTransition; transition?: ViewportTransition };

function runtime(options: PanZoomOptions) {
  // The page of the spike has been open for a while.
  let now = 60_000;
  const { minZoom, maxZoom, translateExtent } = options;
  let viewport = constrain(defaults.defaultViewport, size, minZoom, maxZoom, translateExtent);
  let state: PanZoomState | null = null;
  let wakeAt: number | null = null;
  let running: Running | null = null;
  let pending: Running | null = null;
  let interpolate: 'smooth' | 'linear' = 'smooth';
  let events: string[] = [];
  const limits = { ...options, size };
  const context = () => ({ viewport, options, geometry: { size } });

  const animate = (
    target: (from: Viewport) => Viewport,
    { duration, point }: Pick<ViewportTransitionOptions, 'duration' | 'point'>,
  ) => {
    if (!duration) {
      running = pending = null;
      viewport = target(viewport);
      return;
    }
    // The way is read when the transition starts, as d3 does.
    const prepare = (from: Viewport) =>
      createViewportTransition(from, target(from), { size, duration, interpolate, point });
    pending = { created: now, prepare };
  };
  const apply = (result: ReturnType<typeof panZoomSession.start>) => {
    if (!result) return;
    state = result.state;
    wakeAt = null;
    for (const effect of result.effects) {
      if (effect.type === 'viewport') {
        if (effect.interrupt) running = pending = null;
        if (effect.duration) animate(() => effect.viewport, effect);
        else viewport = effect.viewport;
      } else if (effect.type === 'wake') wakeAt = now + effect.delay;
      else if (effect.type === 'event') events.push(describeEvent(effect));
    }
  };
  const play = (each: Running) => {
    each.transition ??= each.prepare(viewport);
    viewport = each.transition.at(now - each.created);
    return now - each.created < each.transition.duration;
  };

  return {
    start: (input: PanZoomInput extends infer Input ? Omit<Input, 'previous'> : never) => {
      apply(panZoomSession.start({ ...input, previous: state } as PanZoomInput, context()));
    },
    move: (sample: PointerSample) => {
      if (state) apply(panZoomSession.move(state, sample, context()));
    },
    end: (sample: PointerSample) => {
      if (state) apply(panZoomSession.end(state, sample, context()));
    },
    program: (target: (from: Viewport) => Viewport, animation: Animation) => {
      interpolate = animation.interpolate ?? 'smooth';
      animate(target, animation);
    },
    limits,
    wait: (ms: number) => {
      const until = now + ms;
      while (now < until) {
        const next = now + frame;
        if (state && wakeAt !== null && wakeAt <= next) {
          now = wakeAt;
          apply(panZoomSession.tick(state, { time: now, viewportDelta: { x: 0, y: 0 } }, context()));
        }
        now = next;
        if (running && !play(running)) running = null;
        if (pending) {
          running = pending;
          pending = null;
          if (!play(running)) running = null;
        }
      }
    },
    now: () => now,
    viewport: () => viewport,
    takeEvents: () => {
      const taken = events;
      events = [];
      return taken;
    },
  };
}

const describeEvent = ({ name, detail }: PanZoomEvent): string =>
  name === 'paneDragging' ? `dragging ${String(detail)}` : name;

function perform(flow: ReturnType<typeof runtime>, step: Step, held: { button: number }): void {
  const at = ([x, y]: Point) => {
    const point: XYPosition = { x, y };
    return {
      client: point,
      container: point,
      flow: point,
      modifiers: { shift: 'shift' in step, control: 'ctrl' in step, alt: false, meta: false },
      time: flow.now(),
      target: {},
    };
  };
  const mouse = (point: Point): PointerSample => ({
    ...at(point),
    kind: 'pointer',
    pointerId: 1,
    pointerType: 'mouse',
    button: held.button,
    buttons: 1,
  });
  const fingers = (changed: readonly (readonly [number, number, number])[]) =>
    changed.map(([id, x, y]): PointerSample => ({
      ...mouse([x, y]),
      pointerId: 10 + id,
      pointerType: 'touch',
      button: 0,
    }));

  if ('wheel' in step) {
    const [x, y, deltaX, deltaY] = step.wheel;
    const sample: WheelSample = { ...at([x, y]), kind: 'wheel', deltaX, deltaY, deltaMode: step.mode ?? 0 };
    flow.start({ type: 'wheel', sample });
  } else if ('down' in step) {
    held.button = step.button ?? 0;
    flow.start({ type: 'press', sample: mouse(step.down) });
  } else if ('move' in step) flow.move(mouse(step.move));
  else if ('up' in step) flow.end(mouse(step.up));
  else if ('dbl' in step) flow.start({ type: 'doubleClick', sample: at(step.dbl) });
  else if ('touch' in step) {
    for (const sample of fingers(step.changed)) {
      if (step.touch === 'start') flow.start({ type: 'press', sample });
      else flow[step.touch](sample);
    }
  } else if ('wait' in step) flow.wait(step.wait);
  else if ('set' in step) flow.program(() => step.set, step);
  else if ('zoomTo' in step) flow.program((from) => scaleTo(from, step.zoomTo, flow.limits), step);
  else flow.program((from) => scaleBy(from, step.zoomBy, flow.limits), step);
}

function replay({ options, steps }: Trace) {
  const flow = runtime({ ...base, ...options });
  const held = { button: 0 };
  return steps.map((step) => {
    perform(flow, step, held);
    return { viewport: flow.viewport(), events: flow.takeEvents() };
  });
}

describe('recorded traces', () => {
  // The tolerances of ADR-0024.
  it.each(traces.map((trace) => [trace.name, trace] as const))('%s', (_name, trace) => {
    const ours = replay(trace);
    trace.steps.forEach(({ viewport: [x, y, zoom], ...step }, index) => {
      const viewport = ours[index]?.viewport ?? { x: NaN, y: NaN, zoom: NaN };
      const where = `step ${String(index)} ${JSON.stringify(step)}: ${JSON.stringify(viewport)}`;
      expect(Math.abs(viewport.x - x), where).toBeLessThan(1e-6);
      expect(Math.abs(viewport.y - y), where).toBeLessThan(1e-6);
      expect(Math.abs(viewport.zoom - zoom), where).toBeLessThan(1e-9);
    });
  });

  // One input at a time. Left out of the comparison: `click`, which upstream leaves to the browser; that
  // upstream clears a dragging flag that was never set; that it reports the end in a timer of its own, which
  // the next gesture may cancel; and that a pinch arrives finger by finger here.
  it.each(traces.filter(({ steps }) => steps[0]?.events).map((trace) => [trace.name, trace] as const))(
    'events: %s',
    (_name, trace) => {
      const order = (steps: readonly (readonly string[])[]) =>
        steps
          .flat()
          .filter((name) => name !== 'click' && name !== 'moveEnd')
          .filter((name, index, all) => name !== 'dragging false' || all.slice(0, index).includes('dragging true'))
          .filter((name, index, all) => name !== 'move' || all[index - 1] !== 'move');
      const ours = replay(trace).map(({ events }) => events);
      expect(order(ours)).toEqual(order(trace.steps.map(({ events }) => events ?? [])));
      expect(ours.flat().filter((name) => name === 'moveStart').length).toBeGreaterThan(0);
    },
  );
});
