/*
 * The wheel: zoom around the pointer, pan on scroll and the pinch of a trackpad. Ported from xyflow
 * packages/system/src/xypanzoom/eventhandler.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0. The way a
 * wheel gesture holds its point is adapted from d3-zoom 3.0.1 (src/zoom.js), ISC, (c) Mike Bostock; see
 * NOTICE.
 */
import { clamp } from '../../geometry/index.js';
import { defaults, type Viewport, type WheelSample } from '../../model/index.js';
import { scaleBy, translateBy, wheelPanDelta, wheelZoomFactor } from '../../viewport/index.js';
import { event } from '../session/steps.js';
import { wheelPans } from './gate.js';
import {
  begin,
  grabAt,
  hold,
  interrupt,
  preventDefault,
  regrab,
  show,
  step,
  type Context,
  type PanZoomGrab,
  type PanZoomState,
  type PanZoomViewportEffect,
  type Step,
} from './state.js';

/** What the wheel changed, and the gesture kept open for another 150 ms. */
const open = (state: PanZoomState, sample: WheelSample, anchor: PanZoomGrab | null): PanZoomState => ({
  ...state,
  wheel: { until: sample.time + defaults.wheelEndDelay, anchor },
  moving: true,
  latest: sample,
});

function pan(state: PanZoomState, sample: WheelSample, { viewport, geometry, options }: Context): Step {
  const { x, y } = wheelPanDelta(sample, options.panOnScrollMode, options.isMac);
  const speed = options.panOnScrollSpeed;
  const next = translateBy(viewport, { x: -x * speed, y: -y * speed }, { ...options, ...geometry });
  // Upstream reports the first sample as the start only, with the viewport after it.
  const movement = event(state.moving ? 'move' : 'moveStart', next, sample);
  return step(open(state, sample, null), [preventDefault, interrupt(next), movement], sample.time);
}

const zoomed = (state: PanZoomState, sample: WheelSample, before: Viewport, shown: PanZoomViewportEffect) => [
  preventDefault,
  ...begin(state, before, sample),
  shown,
  event('move', shown.viewport, sample),
];

function pinch(state: PanZoomState, sample: WheelSample, context: Context): Step {
  const { viewport, geometry, options } = context;
  const factor = wheelZoomFactor(sample, options.isMac);
  const next = scaleBy(viewport, factor, { ...options, ...geometry }, sample.container);
  return step(open(state, sample, null), zoomed(state, sample, viewport, interrupt(next)), sample.time);
}

/** What the wheel holds. A pointer that has not moved keeps its flow point, also at the translate extent. */
function grabbed(
  anchor: PanZoomGrab | null | undefined,
  sample: WheelSample,
  viewport: Readonly<Viewport>,
): PanZoomGrab {
  const { x, y } = sample.container;
  const still = anchor?.point.x === x && anchor.point.y === y;
  return still ? regrab(anchor, viewport) : grabAt(sample.container, viewport);
}

function zoom(state: PanZoomState, sample: WheelSample, context: Context): Step {
  const { viewport, options } = context;
  const anchor = state.wheel?.anchor;
  const level = clamp(viewport.zoom * wheelZoomFactor(sample, options.isMac), options.minZoom, options.maxZoom);
  // At a limit no gesture starts; the page stays still all the same.
  if (!anchor && level === viewport.zoom) return step(state, [preventDefault], sample.time);
  const grab = grabbed(anchor, sample, viewport);
  const next = hold(context, level, grab);
  const held = { ...grab, viewport: next };
  const { press } = state;
  const pointers = press && !press.touch ? [{ ...held, pointerId: press.pointerId }] : state.pointers;
  const shown = anchor ? show(next) : interrupt(next);
  return step({ ...open(state, sample, held), pointers }, zoomed(state, sample, viewport, shown), sample.time);
}

/** A wheel sample the rules have accepted. */
export function turnWheel(state: PanZoomState, sample: WheelSample, context: Context): Step {
  const { options } = context;
  if (!wheelPans(options, options)) return zoom(state, sample, context);
  return (sample.modifiers.control && options.zoomOnPinch ? pinch : pan)(state, sample, context);
}
