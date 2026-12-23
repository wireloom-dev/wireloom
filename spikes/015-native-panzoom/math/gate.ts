/** The gating of upstream (`filter.ts` and the two wheel handlers) as one pure function. */
export interface GateSample {
  readonly type: 'wheel' | 'mousedown' | 'touchstart' | 'dblclick';
  /** 0 for touches. */
  readonly button: number;
  readonly ctrlKey: boolean;
  /** Number of fingers down, for `touchstart`. */
  readonly touches: number;
}

/** What the input pipeline knows about the element under the pointer (the `nopan` and `nowheel` parts). */
export interface GateTarget {
  readonly noPan: boolean;
  readonly noWheel: boolean;
  /** Inside a node, an edge, the selection box or the node selection. */
  readonly nodeLike: boolean;
}

export interface GateOptions {
  readonly panOnDrag: boolean | readonly number[];
  readonly panOnScroll: boolean;
  readonly zoomOnScroll: boolean;
  readonly zoomOnPinch: boolean;
  readonly zoomOnDoubleClick: boolean;
  readonly preventScrolling: boolean;
  readonly zoomActivationKeyPressed: boolean;
  readonly panActivationKeyPressed: boolean;
}

export interface GateState {
  readonly userSelectionActive: boolean;
  readonly connectionInProgress: boolean;
}

/**
 * `accept`: start or continue the gesture (and prevent the default action).
 * `prevent`: do nothing, but still stop the browser from zooming or scrolling.
 * `ignore`: leave the event alone.
 */
export type Verdict = 'accept' | 'prevent' | 'ignore';

export function gate(sample: GateSample, target: GateTarget, options: GateOptions, state: GateState): Verdict {
  if (sample.type === 'wheel') {
    if (options.panOnScroll && !options.zoomActivationKeyPressed && !state.userSelectionActive) {
      // Pan on scroll never consults the table below: not `nopan`, not `zoomOnScroll`.
      return target.noWheel ? (sample.ctrlKey ? 'prevent' : 'ignore') : 'accept';
    }
    if (target.noWheel) return sample.ctrlKey ? 'prevent' : 'ignore';
    if (!options.preventScrolling && !sample.ctrlKey) return 'ignore';
    return allows(sample, target, options, state) ? 'accept' : 'prevent';
  }
  if (sample.type === 'dblclick' && !options.zoomOnDoubleClick) return 'ignore';
  if (allows(sample, target, options, state)) return 'accept';
  const startsPinch = sample.type === 'touchstart' && sample.touches > 1 && !options.zoomOnPinch;
  return startsPinch ? 'prevent' : 'ignore';
}

/** `createFilter` of upstream, row by row and in its order. */
function allows(sample: GateSample, target: GateTarget, o: GateOptions, state: GateState): boolean {
  const { type, button, ctrlKey } = sample;
  const wheel = type === 'wheel';
  const mousedown = type === 'mousedown';
  const zoomScroll = o.zoomActivationKeyPressed || o.zoomOnScroll;
  const buttons = typeof o.panOnDrag === 'boolean' ? null : o.panOnDrag;

  if ((o.panOnDrag === true || buttons?.includes(1)) && button === 1 && mousedown && target.nodeLike) return true;
  if (!o.panOnDrag && !zoomScroll && !o.panOnScroll && !o.zoomOnDoubleClick && !o.zoomOnPinch) return false;
  if (state.userSelectionActive) return false;
  if (state.connectionInProgress && !wheel) return false;
  if (target.noWheel && wheel) return false;
  if (target.noPan && (!wheel || (o.panOnScroll && !o.zoomActivationKeyPressed))) return false;
  if (!o.zoomOnPinch && ctrlKey && wheel) return false;
  if (!o.zoomOnPinch && type === 'touchstart' && sample.touches > 1) return false;
  if (!zoomScroll && !o.panOnScroll && !(o.zoomOnPinch && ctrlKey) && wheel) return false;
  if (!o.panOnDrag && (mousedown || type === 'touchstart')) return false;
  if (buttons && mousedown && !buttons.includes(button)) return false;
  const buttonAllowed = buttons?.includes(button) || button <= 1;
  return (!ctrlKey || wheel || o.panActivationKeyPressed) && buttonAllowed;
}
