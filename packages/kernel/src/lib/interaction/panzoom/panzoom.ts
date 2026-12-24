import type { PointerSample } from '../../model/index.js';
import type { SessionProtocol } from '../session/index.js';
import { doubleClick } from './double-click.js';
import { canPanZoom } from './gate.js';
import { dragging, liftPointer, movePointer, pressPointer } from './pointers.js';
import {
  idle,
  preventDefault,
  settle,
  step,
  targetOf,
  type Context,
  type PanZoomEffect,
  type PanZoomGeometry,
  type PanZoomInput,
  type PanZoomOptions,
  type PanZoomState,
  type Step,
} from './state.js';
import { turnWheel } from './wheel.js';

export type {
  PanZoomDoubleClick,
  PanZoomEffect,
  PanZoomEvent,
  PanZoomGeometry,
  PanZoomGrab,
  PanZoomInput,
  PanZoomOptions,
  PanZoomPointer,
  PanZoomPress,
  PanZoomState,
  PanZoomViewportEffect,
} from './state.js';

function start(input: PanZoomInput, context: Context): Step | null {
  const { options } = context;
  const { sample } = input;
  const state = input.previous ?? idle;
  if (input.type === 'doubleClick') {
    const effects = doubleClick(input.sample, context);
    return effects && step(state, effects, sample.time);
  }

  const target = targetOf(sample.target);
  const { control } = sample.modifiers;
  if (input.type === 'wheel') {
    const verdict = canPanZoom({ type: 'wheel', button: 0, control, touches: 0 }, target, options, options);
    if (verdict === 'accept') return turnWheel(state, input.sample, context);
    return verdict === 'prevent' ? step(state, [preventDefault], sample.time) : null;
  }

  const { pointerId, pointerType, button } = input.sample;
  const touch = pointerType === 'touch';
  const touches = touch ? state.pointers.filter((pointer) => pointer.pointerId !== pointerId).length + 1 : 0;
  const verdict = canPanZoom(
    { type: touch ? 'touch' : 'mouse', button: touch ? 0 : button, control, touches },
    { ...target, nodeLike: target.nodeLike || input.onNodesSelection === true },
    options,
    options,
  );
  if (verdict === 'accept') return pressPointer(state, input.sample, context);
  return verdict === 'prevent' ? step(state, [preventDefault], sample.time) : null;
}

/**
 * Pan and zoom by mouse, pen, touch and wheel. A flow has one session: the wheel turns while the mouse
 * drags, and a second finger makes a pan a pinch.
 *
 * - `start` takes every press, wheel sample and double click, with the state of the last step as `previous`,
 *   and asks {@link canPanZoom}. `null` leaves the input alone. A state that has `ended` can come back too:
 *   it may be the answer to an input that was only prevented, or that asked for a transition.
 * - `move` and `end` take the pointers `start` has accepted; others change nothing. `end` leaves the session
 *   active while another finger is down or the wheel is still open.
 * - `tick` ends the wheel gesture 150 ms after its last sample, when the `wake` effect says so.
 * - `cancel` ends everything and keeps the viewport, as upstream does when the browser takes a touch away.
 *
 * It keeps the viewport object it asked for. When the next context has another one, something else moved
 * the viewport, and the pointers take hold of it anew.
 */
export const panZoomSession: SessionProtocol<
  PanZoomInput,
  PanZoomState,
  PanZoomGeometry,
  PanZoomOptions,
  PanZoomEffect,
  PointerSample
> = {
  start,
  move: movePointer,
  end: liftPointer,
  cancel(state, { viewport }) {
    const [next, end] = settle({ ...state, press: null, pointers: [], wheel: null }, viewport, null);
    return { state: { ...next, status: 'cancelled' }, effects: [...dragging(state.press, false, null), ...end] };
  },
  tick(state, { time }, { viewport }) {
    if (!state.wheel || time < state.wheel.until) return step(state, [], time);
    const [next, end] = settle({ ...state, wheel: null }, viewport, state.latest);
    return step(next, end, time);
  },
};
