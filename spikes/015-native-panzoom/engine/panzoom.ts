/**
 * Pan and zoom on one `Viewport` signal. Input arrives as plain samples with pane-relative points, so the
 * controller runs in Node. What it keeps between events is the state of the running gesture or transition,
 * never a viewport of its own.
 */
import type { WritableSignal } from '@angular/core';
import { gate, type GateOptions, type GateState, type GateTarget, type Verdict } from '../math/gate';
import {
  anchored,
  clampZoom,
  constrainViewport,
  cubicInOut,
  panOnScroll,
  panViewport,
  scrollDelta,
  toFlow,
  viewportTween,
  wheelDelta,
  zoomAround,
  type Bounds,
  type Extent,
  type Interpolation,
  type PanOnScrollMode,
  type Point,
  type Viewport,
  type WheelSample,
} from '../math/viewport';
import type { Clock } from './clock';

export interface PanZoomOptions extends GateOptions {
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly translateExtent: Extent;
  readonly panOnScrollMode: PanOnScrollMode;
  readonly panOnScrollSpeed: number;
  readonly paneDragThreshold: number;
  readonly mac: boolean;
}

export const defaultOptions: PanZoomOptions = {
  panOnDrag: true,
  panOnScroll: false,
  zoomOnScroll: true,
  zoomOnPinch: true,
  zoomOnDoubleClick: true,
  preventScrolling: true,
  zoomActivationKeyPressed: false,
  panActivationKeyPressed: false,
  minZoom: 0.5,
  maxZoom: 2,
  translateExtent: [
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ],
  panOnScrollMode: 'free',
  panOnScrollSpeed: 0.5,
  paneDragThreshold: 1,
  mac: false,
};

export interface TransitionOptions {
  readonly duration?: number | undefined;
  readonly ease?: ((t: number) => number) | undefined;
  readonly interpolate?: Interpolation | undefined;
}

export interface Touch {
  readonly id: number;
  readonly point: Point;
}

export type GestureKind = 'wheel' | 'drag' | 'touch';

export interface PanZoomHost {
  readonly viewport: WritableSignal<Viewport>;
  readonly size: () => Point;
  readonly options: () => PanZoomOptions;
  readonly state?: () => GateState;
  readonly clock: Clock;
  /** Synchronous projection of the signal, for writing the DOM transform inside the event handler. */
  readonly project?: ((viewport: Viewport) => void) | undefined;
  readonly gestureStart?: (kind: GestureKind) => void;
  readonly gestureEnd?: (kind: GestureKind) => void;
}

/** A grabbed flow point. `seen` detects that something else moved the viewport since the last write. */
interface Grab {
  point: Point;
  flow: Point;
  seen: Viewport;
}
interface Finger extends Grab {
  readonly id: number;
}

interface Transition {
  readonly created: number;
  readonly duration: number;
  readonly ease: (t: number) => number;
  readonly prepare: (from: Viewport) => (t: number) => Viewport;
  readonly done: (completed: boolean) => void;
  at?: (t: number) => Viewport;
}

const idle: GateState = { userSelectionActive: false, connectionInProgress: false };
const noTarget: GateTarget = { noPan: false, noWheel: false, nodeLike: false };
const WHEEL_END = 150;
const TOUCH_DELAY = 500;
const TAP_DISTANCE = 10;
const DOUBLE_CLICK_DURATION = 250;

export function createPanZoom(host: PanZoomHost) {
  const { clock, viewport } = host;
  const state = () => host.state?.() ?? idle;
  const bounds = (): Bounds => {
    const o = host.options();
    return { size: host.size(), zoomRange: [o.minZoom, o.maxZoom], translateExtent: o.translateExtent };
  };

  // While a button is down, the wheel and the drag hold the same grab, as the one mouse anchor of d3-zoom.
  let wheel: { readonly grab: Grab; cancel: () => void } | null = null;
  let scrollEnd: (() => void) | null = null;
  let drag: (Grab & { readonly start: Point; moved: boolean }) | null = null;
  let touch: { fingers: Finger[]; readonly start: Point; moved: boolean; taps: number } | null = null;
  let firstTap: { time: number; point: Point } | null = null;
  let touchEnded = -Infinity;
  let running: Transition | null = null;
  let pending: Transition | null = null;
  let cancelFrame: (() => void) | null = null;
  // Upstream keeps one interpolation per pane: every programmatic change sets it, a double click reuses it.
  let interpolation: Interpolation = 'smooth';

  function write(next: Viewport): void {
    if (next === viewport()) return;
    viewport.set(next);
    host.project?.(next);
  }

  function interrupt(): void {
    const stopped = [running, pending];
    running = pending = null;
    cancelFrame?.();
    cancelFrame = null;
    for (const transition of stopped) transition?.done(false);
  }

  function step(transition: Transition): void {
    const elapsed = clock.now() - transition.created;
    const t = transition.duration <= elapsed ? 1 : elapsed / transition.duration;
    transition.at ??= transition.prepare(viewport());
    write(transition.at(t === 1 ? 1 : transition.ease(t)));
    if (t === 1 && running === transition) {
      running = null;
      transition.done(true);
    }
  }

  function tick(): void {
    cancelFrame = null;
    if (pending) {
      // The older transition runs until the newer one starts, as with d3-transition.
      const next = pending;
      pending = null;
      if (running) step(running);
      running?.done(false);
      running = next;
    }
    if (running) step(running);
    if (running || pending) cancelFrame ??= clock.frame(tick);
  }

  /** `target` and the interpolation are read when the transition starts, the target from the viewport then. */
  function transition(
    target: (from: Viewport) => Viewport,
    { duration = 0, ease = cubicInOut }: TransitionOptions = {},
    point?: Point,
  ): Promise<boolean> {
    if (duration <= 0) {
      interrupt();
      write(target(viewport()));
      return Promise.resolve(true);
    }
    return new Promise((done) => {
      pending?.done(false);
      const prepare = (from: Viewport) => viewportTween(from, target(from), host.size(), interpolation, point);
      pending = { created: clock.now(), duration, ease, prepare, done };
      cancelFrame ??= clock.frame(tick);
    });
  }

  const centre = (): Point => [host.size()[0] / 2, host.size()[1] / 2];
  function program(
    target: (from: Viewport) => Viewport,
    options: TransitionOptions = {},
    point?: Point,
  ): Promise<boolean> {
    interpolation = options.interpolate ?? 'smooth';
    return transition(target, options, point);
  }
  const setViewport = (to: Viewport, options?: TransitionOptions) => program(() => to, options);
  const zoomTo = (zoom: number, options?: TransitionOptions, point?: Point) =>
    program((from) => zoomAround(from, zoom, point ?? centre(), bounds()), options, point);
  const zoomBy = (factor: number, options?: TransitionOptions) =>
    program((from) => zoomAround(from, from.zoom * factor, centre(), bounds()), options);

  function regrab(grab: Grab, current: Viewport): void {
    if (grab.seen !== current) grab.flow = toFlow(current, grab.point);
    grab.seen = current;
  }

  function hold(grab: Grab, zoom: number, point: Point, flow: Point): void {
    const current = viewport();
    write(constrainViewport(anchored(current, zoom, point, flow), host.size(), host.options().translateExtent));
    grab.seen = viewport();
  }

  function onWheel(sample: WheelSample & { point: Point }, target: GateTarget = noTarget): Verdict {
    const o = host.options();
    const verdict = gate({ ...sample, type: 'wheel', button: 0, touches: 0 }, target, o, state());
    if (verdict !== 'accept') return verdict;

    if (o.panOnScroll && !o.zoomActivationKeyPressed && !state().userSelectionActive) {
      const current = viewport();
      interrupt();
      if (sample.ctrlKey && o.zoomOnPinch) {
        const zoom = (current.zoom || 1) * 2 ** wheelDelta(sample, o.mac);
        write(zoomAround(current, zoom, sample.point, bounds()));
        return verdict;
      }
      write(panOnScroll(current, scrollDelta(sample, o.panOnScrollMode, o.mac), o.panOnScrollSpeed, bounds()));
      if (scrollEnd) scrollEnd();
      else host.gestureStart?.('wheel');
      scrollEnd = clock.timeout(() => {
        scrollEnd = null;
        host.gestureEnd?.('wheel');
      }, WHEEL_END);
      return verdict;
    }

    const current = viewport();
    const zoom = clampZoom(current.zoom * 2 ** wheelDelta(sample, o.mac), [o.minZoom, o.maxZoom]);
    let session = wheel;
    if (session) {
      const { grab } = session;
      regrab(grab, current);
      if (grab.point[0] !== sample.point[0] || grab.point[1] !== sample.point[1]) {
        grab.point = sample.point;
        grab.flow = toFlow(current, sample.point);
      }
      session.cancel();
    } else {
      // At a zoom limit a new gesture does not start at all.
      if (zoom === current.zoom) return 'prevent';
      const flow = toFlow(current, sample.point);
      const grab: Grab = drag ?? { point: sample.point, flow, seen: current };
      Object.assign(grab, { point: sample.point, flow, seen: current });
      session = { grab, cancel: () => undefined };
      wheel = session;
      interrupt();
      host.gestureStart?.('wheel');
    }
    session.cancel = clock.timeout(() => {
      wheel = null;
      host.gestureEnd?.('wheel');
    }, WHEEL_END);
    hold(session.grab, zoom, session.grab.point, session.grab.flow);
    return verdict;
  }

  function mouseDown(
    sample: { point: Point; button: number; ctrlKey: boolean },
    target: GateTarget = noTarget,
  ): Verdict {
    // Browsers emulate a mousedown after a touch.
    if (clock.now() - touchEnded < TOUCH_DELAY) return 'ignore';
    const o = host.options();
    const verdict = gate({ ...sample, type: 'mousedown', touches: 0 }, target, o, state());
    if (verdict !== 'accept') return verdict;
    const current = viewport();
    interrupt();
    // A wheel gesture that is still open gives up its anchor; its end still fires.
    wheel = null;
    const moved = o.paneDragThreshold <= 0;
    drag = { point: sample.point, start: sample.point, flow: toFlow(current, sample.point), seen: current, moved };
    if (moved) host.gestureStart?.('drag');
    return verdict;
  }

  function mouseMove(point: Point): void {
    if (!drag) return;
    const current = viewport();
    regrab(drag, current);
    drag.point = point;
    if (!drag.moved) {
      const dx = point[0] - drag.start[0];
      const dy = point[1] - drag.start[1];
      if (dx * dx + dy * dy <= host.options().paneDragThreshold ** 2) return;
      drag.moved = true;
      host.gestureStart?.('drag');
    }
    hold(drag, current.zoom, point, drag.flow);
  }

  function mouseUp(): void {
    if (drag?.moved) host.gestureEnd?.('drag');
    drag = null;
  }

  function doubleClick(point: Point, shiftKey: boolean, target: GateTarget = noTarget): Verdict {
    const sample = { type: 'dblclick' as const, button: 0, ctrlKey: false, touches: 0 };
    const verdict = gate(sample, target, host.options(), state());
    if (verdict === 'accept') {
      const from = viewport();
      const to = zoomAround(from, from.zoom * (shiftKey ? 0.5 : 2), point, bounds());
      void transition(() => to, { duration: DOUBLE_CLICK_DURATION }, point);
    }
    return verdict;
  }

  /** `all` are the fingers on the screen, `changed` the number that just arrived. */
  function touchStart(all: readonly Touch[], changed: number, target: GateTarget = noTarget): Verdict {
    const sample = { type: 'touchstart' as const, button: 0, ctrlKey: false, touches: all.length };
    const verdict = gate(sample, target, host.options(), state());
    const first = all[0];
    if (verdict !== 'accept' || !first) return verdict;
    if (!touch || all.length === changed) {
      touch = { fingers: [], start: first.point, moved: false, taps: 0 };
    }
    const current = viewport();
    let started = false;
    for (const { id, point } of all) {
      const finger: Finger = { id, point, flow: toFlow(current, point), seen: current };
      if (touch.fingers.length === 0) {
        started = true;
        touch.taps = firstTap && clock.now() - firstTap.time < TOUCH_DELAY ? 2 : 1;
      } else if (touch.fingers.length > 1 || touch.fingers[0]?.id === id) {
        continue;
      } else {
        touch.taps = 0;
      }
      touch.fingers.push(finger);
    }
    if (started) {
      if (touch.taps < 2) firstTap = { time: clock.now(), point: first.point };
      interrupt();
      host.gestureStart?.('touch');
    }
    return verdict;
  }

  function touchMove(changed: readonly Touch[]): void {
    if (!touch) return;
    const current = viewport();
    for (const finger of touch.fingers) {
      regrab(finger, current);
      finger.point = changed.find((t) => t.id === finger.id)?.point ?? finger.point;
    }
    const [a, b] = touch.fingers;
    if (!a) return;
    if (!touch.moved) {
      const dx = a.point[0] - touch.start[0];
      const dy = a.point[1] - touch.start[1];
      touch.moved = !!b || dx * dx + dy * dy > host.options().paneDragThreshold ** 2;
      if (!touch.moved) return;
    }
    let zoom = current.zoom;
    let { point, flow }: { point: Point; flow: Point } = a;
    if (b) {
      const o = host.options();
      const screen = (b.point[0] - a.point[0]) ** 2 + (b.point[1] - a.point[1]) ** 2;
      const world = (b.flow[0] - a.flow[0]) ** 2 + (b.flow[1] - a.flow[1]) ** 2;
      zoom = clampZoom(Math.sqrt(screen / world), [o.minZoom, o.maxZoom]);
      point = [(a.point[0] + b.point[0]) / 2, (a.point[1] + b.point[1]) / 2];
      flow = [(a.flow[0] + b.flow[0]) / 2, (a.flow[1] + b.flow[1]) / 2];
    }
    hold(a, zoom, point, flow);
    if (b) b.seen = a.seen;
  }

  /** `changed` are the fingers that just left. */
  function touchEnd(changed: readonly Touch[], target: GateTarget = noTarget): void {
    if (!touch) return;
    touchEnded = clock.now();
    touch.fingers = touch.fingers.filter((f) => !changed.some((t) => t.id === f.id));
    const left = touch.fingers[0];
    if (left) {
      left.seen = viewport();
      left.flow = toFlow(left.seen, left.point);
      return;
    }
    const tap = changed.at(-1)?.point;
    const isDoubleTap =
      touch.taps === 2 &&
      tap &&
      firstTap &&
      Math.hypot(firstTap.point[0] - tap[0], firstTap.point[1] - tap[1]) < TAP_DISTANCE;
    touch = null;
    host.gestureEnd?.('touch');
    if (isDoubleTap) doubleClick(tap, false, target);
  }

  return {
    /** The initial viewport: zoom clamped, then constrained to the translate extent. */
    init(initial: Viewport): void {
      const o = host.options();
      const zoom = clampZoom(initial.zoom, [o.minZoom, o.maxZoom]);
      const next = zoom === initial.zoom ? initial : { ...initial, zoom };
      viewport.set(constrainViewport(next, host.size(), o.translateExtent));
      host.project?.(viewport());
    },
    setViewport,
    setViewportConstrained: (to: Viewport, options?: TransitionOptions) =>
      setViewport(constrainViewport(to, host.size(), host.options().translateExtent), options),
    zoomTo,
    zoomBy,
    /** For auto-pan: screen pixels. */
    panBy(dx: number, dy: number): void {
      interrupt();
      write(panViewport(viewport(), dx, dy, bounds()));
    },
    wheel: onWheel,
    mouseDown,
    mouseMove,
    mouseUp,
    doubleClick,
    touchStart,
    touchMove,
    touchEnd,
    destroy(): void {
      interrupt();
      wheel?.cancel();
      scrollEnd?.();
      wheel = drag = touch = null;
    },
  };
}

export type PanZoom = ReturnType<typeof createPanZoom>;
