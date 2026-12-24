/*
 * Which input may move the viewport. Ported from xyflow packages/system/src/xypanzoom/filter.ts and
 * the two wheel handlers of eventhandler.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0; the way the
 * pressed keys change the options is the one of packages/react/src/container/FlowRenderer/index.tsx.
 */

/** What an input is, as far as {@link canPanZoom} needs to know. */
export type PanZoomSample = Readonly<{
  /** `mouse` and `touch` are presses; a pen counts as a mouse. */
  type: 'wheel' | 'mouse' | 'touch' | 'doubleClick';
  /** The button that went down, 0 for everything that is not a mouse. */
  button: number;
  /** Whether the control key is held. A wheel with it is the pinch of a trackpad. */
  control: boolean;
  /** How many fingers are down, the new one included; 0 for everything that is not a touch. */
  touches: number;
}>;

/** Where an input happened. */
export type PanZoomTarget = Readonly<{
  /** Inside a boundary that opts out of panning. */
  noPan: boolean;
  /** Inside a boundary that opts out of the wheel. */
  noWheel: boolean;
  /** Inside a node, an edge or the box around the selected nodes. */
  nodeLike: boolean;
}>;

/** What the application allows, and the keys that change it while they are held. */
export type PanZoomGateOptions = Readonly<{
  /** Whether a drag pans, or the mouse buttons that do. */
  panOnDrag: boolean | readonly number[];
  panOnScroll: boolean;
  zoomOnScroll: boolean;
  zoomOnPinch: boolean;
  zoomOnDoubleClick: boolean;
  /** Whether the page stays still under a wheel that zooms. */
  preventScrolling: boolean;
  /** While it is held a drag selects and never pans. */
  selectionKeyPressed: boolean;
  /** While it is held every drag and the wheel pan. */
  panActivationKeyPressed: boolean;
  /** While it is held the wheel zooms, whatever the options say. */
  zoomActivationKeyPressed: boolean;
}>;

/** What else is going on in the flow. */
export type PanZoomGateState = Readonly<{
  /** A marquee is being drawn. */
  userSelectionActive: boolean;
  connectionInProgress: boolean;
}>;

/**
 * - `accept`: the input pans or zooms.
 * - `prevent`: it does nothing, and the browser must not scroll or zoom the page either.
 * - `ignore`: it is not for the viewport.
 */
export type PanZoomVerdict = 'accept' | 'prevent' | 'ignore';

type Query = PanZoomSample & PanZoomTarget & PanZoomGateOptions & PanZoomGateState & Readonly<{ wheelPans: boolean }>;
/** `refuse` is what the filter of upstream answers with `false`: a refused wheel is still prevented. */
type Rule = readonly [answer: PanZoomVerdict | 'refuse', applies: (query: Query) => boolean];

const isPress = ({ type }: Query): boolean => type === 'mouse' || type === 'touch';
const lists = ({ panOnDrag }: Query, button: number): boolean => Array.isArray(panOnDrag) && panOnDrag.includes(button);

const nothingAllowed = (q: Query): boolean =>
  q.panOnDrag === false && !q.zoomOnScroll && !q.panOnScroll && !q.zoomOnDoubleClick && !q.zoomOnPinch;

/** The first rule that applies answers. Without one the input is accepted. */
const rules: readonly Rule[] = [
  // The wheel handlers. Wheel panning asks nothing further: not `noPan`, not `zoomOnScroll`.
  ['prevent', (q) => q.type === 'wheel' && q.noWheel && q.control],
  ['ignore', (q) => q.type === 'wheel' && q.noWheel],
  ['accept', (q) => q.type === 'wheel' && q.wheelPans],
  ['ignore', (q) => q.type === 'wheel' && !q.preventScrolling && !q.control],
  ['ignore', (q) => q.type === 'doubleClick' && !q.zoomOnDoubleClick],
  // The filter, in its order. A middle button pans from anywhere, also during a marquee.
  ['accept', (q) => q.type === 'mouse' && q.button === 1 && q.nodeLike && (q.panOnDrag === true || lists(q, 1))],
  ['refuse', nothingAllowed],
  ['refuse', (q) => q.userSelectionActive],
  ['refuse', (q) => q.type !== 'wheel' && q.connectionInProgress],
  ['refuse', (q) => q.type !== 'wheel' && q.noPan],
  ['refuse', (q) => q.type === 'wheel' && q.control && !q.zoomOnPinch],
  ['prevent', (q) => q.type === 'touch' && q.touches > 1 && !q.zoomOnPinch],
  ['refuse', (q) => q.type === 'wheel' && !q.control && !q.zoomOnScroll],
  ['refuse', (q) => isPress(q) && q.panOnDrag === false],
  ['refuse', (q) => q.type === 'mouse' && (q.panOnDrag === true ? q.button > 1 : !lists(q, q.button))],
  ['refuse', (q) => q.type !== 'wheel' && q.control && !q.panActivationKeyPressed],
];

/** Whether the wheel pans now instead of zooming. */
export function wheelPans(options: PanZoomGateOptions, state: PanZoomGateState): boolean {
  const pans = options.panOnScroll || options.panActivationKeyPressed;
  return pans && !options.zoomActivationKeyPressed && !state.userSelectionActive;
}

/**
 * Whether an input may move the viewport: every rule of upstream's filter and wheel handlers in one table.
 *
 * @param sample - the input
 * @param target - where it happened
 * @param options - what the application allows, and the pressed keys
 * @param state - what else is going on
 */
export function canPanZoom(
  sample: PanZoomSample,
  target: PanZoomTarget,
  options: PanZoomGateOptions,
  state: PanZoomGateState,
): PanZoomVerdict {
  const query: Query = {
    ...sample,
    ...target,
    ...options,
    ...state,
    panOnScroll: options.panOnScroll || options.panActivationKeyPressed,
    panOnDrag: !options.selectionKeyPressed && (options.panActivationKeyPressed || options.panOnDrag),
    zoomOnScroll: options.zoomOnScroll || options.zoomActivationKeyPressed,
    wheelPans: wheelPans(options, state),
  };
  const answer = rules.find(([, applies]) => applies(query))?.[0] ?? 'accept';
  if (answer !== 'refuse') return answer;
  return sample.type === 'wheel' ? 'prevent' : 'ignore';
}
