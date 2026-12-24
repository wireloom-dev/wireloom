import type { FlowPart } from '../types';
import type { WlResizeControl } from './wl-resize-control';

/** The key of the control in its part. */
export const CONTROL = Symbol('resize control');

/** The part of a control. It leads the gesture to the control that was pressed, with its limits and its outputs. */
export type ControlPart = FlowPart & { readonly [CONTROL]?: WlResizeControl };

/** The control behind a part, or `undefined` for any other part. */
export const controlOf = (part: FlowPart): WlResizeControl | undefined => (part as ControlPart)[CONTROL];
