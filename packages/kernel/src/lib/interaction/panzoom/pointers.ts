/*
 * Presses: drag pan, pinch, click and double tap. Ported from xyflow
 * packages/system/src/xypanzoom/eventhandler.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0. The
 * bookkeeping of fingers and taps is adapted from d3-zoom 3.0.1 (src/zoom.js), ISC, (c) Mike Bostock;
 * see NOTICE.
 */
import { clamp } from '../../geometry/index.js';
import type { PointerSample, XYPosition } from '../../model/index.js';
import { doubleClick } from './double-click.js';
import {
  begin,
  grabAt,
  hold,
  interrupt,
  moved,
  preventDefault,
  regrab,
  settle,
  show,
  step,
  type Context,
  type PanZoomEvent,
  type PanZoomGrab,
  type PanZoomPress,
  type PanZoomState,
  type Step,
} from './state.js';

// d3-zoom:src/zoom.js, `touchDelay` and `tapDistance`: milliseconds and pixels.
const touchDelay = 500;
const tapDistance = 10;

const distance = (a: Readonly<XYPosition>, b: Readonly<XYPosition>): number => Math.hypot(b.x - a.x, b.y - a.y);
const middle = (a: Readonly<XYPosition>, b: Readonly<XYPosition>): XYPosition => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const without = <Held extends { pointerId: number }>(pointers: readonly Held[], pointerId: number): Held[] =>
  pointers.filter((pointer) => pointer.pointerId !== pointerId);

/** The dragging flag changes, for a press that pans. A touch does not have it. */
export const dragging = (press: PanZoomPress | null, on: boolean, sample: PointerSample | null): PanZoomEvent[] =>
  press?.dragging && !press.touch ? [{ type: 'event', name: 'paneDragging', detail: on, sample }] : [];

/** A press the rules have accepted, or `null` when it cannot join the pointers that are down. */
export function pressPointer(state: PanZoomState, sample: PointerSample, context: Context): Step | null {
  const { viewport, options } = context;
  const { pointerId, button, client, container: point, time } = sample;
  const touch = sample.pointerType === 'touch';
  // Browsers emulate a mouse press after a touch.
  if (!touch && state.touchEnded !== null && time - state.touchEnded < touchDelay) return null;
  if (state.press && state.press.touch !== touch) return null;

  const pointer = { ...grabAt(point, viewport), pointerId };
  const others = without(state.pointers, pointerId);
  if (others.length > 1) return null;
  if (state.press && others.length === 1 && touch) {
    return step({ ...state, press: { ...state.press, taps: 0 }, pointers: [...others, pointer] }, [], time);
  }

  const again = touch && state.tap !== null && time - state.tap.time < touchDelay;
  const pans = options.paneDragThreshold <= 0;
  const press = { pointerId, touch, button, client, crossed: false, dragging: pans, taps: again ? 2 : 1 };
  return step(
    {
      ...state,
      press,
      pointers: [pointer],
      // An open wheel gesture lets go; it still ends in its own time.
      wheel: state.wheel && { ...state.wheel, anchor: null },
      tap: touch && !again ? { time, point } : state.tap,
      moving: state.moving || pans,
      latest: sample,
    },
    [
      // Only for the middle button, which would scroll the page: a prevented press focuses nothing.
      ...(button === 1 ? [preventDefault] : []),
      interrupt(viewport),
      ...(pans ? begin(state, viewport, sample) : []),
      ...dragging(press, true, sample),
    ],
    time,
  );
}

/** The zoom and the flow point that one pointer asks for, or two together. */
function aim(one: PanZoomGrab, two: PanZoomGrab | undefined, { viewport, options }: Context) {
  if (!two) return { zoom: viewport.zoom, held: one };
  const apart = distance(one.flow, two.flow);
  // Fingers that hold the same flow point say nothing about the zoom.
  const zoom = apart === 0 ? viewport.zoom : distance(one.point, two.point) / apart;
  return {
    zoom: clamp(zoom, options.minZoom, options.maxZoom),
    held: { point: middle(one.point, two.point), flow: middle(one.flow, two.flow) },
  };
}

/** One of the pointers moved. Another pointer changes nothing. */
export function movePointer(state: PanZoomState, sample: PointerSample, context: Context): Step {
  const { viewport, options } = context;
  const { press, wheel } = state;
  const { pointerId, client, container: point, time } = sample;
  const pointer = state.pointers.find((each) => each.pointerId === pointerId);
  if (!press || !pointer) return step(state, [], time);

  const lead = { ...regrab(pointer, viewport), point, pointerId };
  const [other] = without(state.pointers, pointerId).map((each) => ({ ...each, ...regrab(each, viewport) }));
  // What the pointers hold, and with the mouse the wheel too.
  const holding = (next = viewport): Pick<PanZoomState, 'pointers' | 'wheel'> => {
    const pointers = [lead, ...(other ? [other] : [])].map((each) => ({ ...each, viewport: next }));
    const shares = wheel?.anchor && !press.touch;
    return { pointers, wheel: shares ? { ...wheel, anchor: { ...lead, viewport: next } } : wheel };
  };

  const far = distance(client, press.client) > Math.max(0, options.paneDragThreshold);
  const crossed = press.crossed || far || other !== undefined || pointerId !== press.pointerId;
  if (!crossed && !press.dragging) return step({ ...state, ...holding(), latest: sample }, [], time);

  const { zoom, held } = aim(lead, other, context);
  const next = hold(context, zoom, held);
  const now = { ...press, crossed, dragging: true };
  return step(
    { ...state, ...holding(next), press: now, moving: true, latest: sample },
    [
      ...begin(state, viewport, sample),
      ...(press.dragging ? [] : dragging(now, true, sample)),
      show(next),
      moved('move', next, sample),
    ],
    time,
  );
}

/** What a press without a pan was. */
function clicked({ button, crossed, taps }: PanZoomPress, sample: PointerSample): PanZoomEvent[] {
  if (crossed || taps === 0) return [];
  if (button === 0) return [{ type: 'event', name: 'click', detail: null, sample }];
  return button === 2 ? [{ type: 'event', name: 'paneContextMenu', detail: null, sample }] : [];
}

/** One of the pointers came up. A finger that stays goes on panning. */
export function liftPointer(state: PanZoomState, sample: PointerSample, context: Context): Step {
  const { viewport } = context;
  const { press, tap } = state;
  const { pointerId, container: point, time } = sample;
  const rest = without(state.pointers, pointerId);
  if (!press || rest.length === state.pointers.length) return step(state, [], time);
  if (rest.length > 0) {
    const pointers = rest.map((each) => ({ ...each, ...grabAt(each.point, viewport) }));
    return step({ ...state, pointers, latest: sample }, [], time);
  }

  const touchEnded = press.touch ? time : state.touchEnded;
  const [next, end] = settle({ ...state, press: null, pointers: [], touchEnded, latest: sample }, viewport, sample);
  const isDoubleTap = press.taps === 2 && tap !== null && distance(tap.point, point) < tapDistance;
  const zooms = isDoubleTap ? (doubleClick(sample, context) ?? []) : [];
  return step(next, [...clicked(press, sample), ...dragging(press, false, sample), ...end, ...zooms], time);
}
