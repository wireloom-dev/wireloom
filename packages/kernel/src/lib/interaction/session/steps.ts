/* What the sessions say in the same way. Not part of the public API. */
import { pointToRendererPoint } from '../../geometry/index.js';
import type { Dimensions, InputSample, Transform, Viewport, XYPosition } from '../../model/index.js';
import { calcAutoPan } from '../../viewport/index.js';
import type { AutoPanEffect, EventEffect, SessionState } from './protocol.js';

/** A step that asks for nothing. */
export const rest = <State extends SessionState>(state: State): { state: State; effects: [] } => ({
  state,
  effects: [],
});

/** Something happened. */
export const event = <Name extends string, Detail>(
  name: Name,
  detail: Detail,
  sample: InputSample | null,
): EventEffect<Name, Detail> => ({ type: 'event', name, detail, sample });

export const transformOf = ({ x, y, zoom }: Readonly<Viewport>): Transform => [x, y, zoom];

/** A point of the pane in flow coordinates. */
export const toFlow = (point: Readonly<XYPosition>, viewport: Readonly<Viewport>): XYPosition =>
  pointToRendererPoint(point, transformOf(viewport));

export const isSamePoint = (a: Readonly<XYPosition> | null, b: Readonly<XYPosition> | null): boolean =>
  a?.x === b?.x && a?.y === b?.y;

/** The velocity of an auto-pan, `null` for none. */
export const velocityOf = ([x, y]: readonly [number, number]): XYPosition | null =>
  x === 0 && y === 0 ? null : { x, y };

/** The velocity to pan with while the pointer is here, `null` for none. */
export const autoPanAt = (
  isOn: boolean,
  pointer: Readonly<XYPosition>,
  size: Readonly<Dimensions>,
  speed: number,
): XYPosition | null => (isOn ? velocityOf(calcAutoPan(pointer, size, speed)) : null);

export const autoPan = (velocity: Readonly<XYPosition> | null): AutoPanEffect => ({ type: 'autoPan', velocity });

/** Adds the auto-pan request to a step when the velocity is not the one asked for before. */
export function requestAutoPan<
  State extends SessionState & Readonly<{ drag: Readonly<{ autoPan: Readonly<XYPosition> | null }> }>,
  Effect,
>(
  state: State,
  effects: readonly Effect[],
  velocity: Readonly<XYPosition> | null,
): { state: State; effects: readonly (Effect | AutoPanEffect)[] } {
  if (isSamePoint(velocity, state.drag.autoPan)) return { state, effects };
  return {
    state: { ...state, drag: { ...state.drag, autoPan: velocity } },
    effects: [...effects, autoPan(velocity)],
  };
}
