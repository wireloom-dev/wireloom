import type {
  CoordinateExtent,
  Dimensions,
  ModifierKeys,
  PanOnScrollMode,
  PointerSample,
  SampleTarget,
  Viewport,
  WheelSample,
  XYPosition,
} from '../../model/index.js';
import { constrain, placeAt } from '../../viewport/index.js';
import type {
  EventEffect,
  PreventDefaultEffect,
  SessionContext,
  SessionState,
  SessionStep,
  ViewportEffect,
  WakeEffect,
} from '../session/index.js';
import type { PanZoomGateOptions, PanZoomGateState, PanZoomTarget } from './gate.js';

/** What the runtime knows about the pane. */
export type PanZoomGeometry = Readonly<{
  /** The size of the pane, in screen pixels. */
  size: Readonly<Dimensions>;
}>;

/** The options of a pan and zoom session, read anew at every step. */
export type PanZoomOptions = PanZoomGateOptions &
  PanZoomGateState &
  Readonly<{
    minZoom: number;
    maxZoom: number;
    translateExtent: CoordinateExtent;
    panOnScrollMode: PanOnScrollMode;
    panOnScrollSpeed: number;
    /** How many screen pixels a press moves before it pans; until then it is a click. */
    paneDragThreshold: number;
    /** Whether the platform is macOS. */
    isMac: boolean;
  }>;

/** A double click, for which there is no pointer sample. */
export type PanZoomDoubleClick = Readonly<{
  container: Readonly<XYPosition>;
  modifiers: ModifierKeys;
  target: SampleTarget;
  time: number;
}>;

/**
 * What a session starts with, or goes on with: every press, every wheel sample and every double click
 * comes in here, because the rules are asked for each of them.
 */
export type PanZoomInput = (
  | Readonly<{
      type: 'press';
      sample: PointerSample;
      /** Whether the press is on the box around the selected nodes, which has no id in the target. */
      onNodesSelection?: boolean;
    }>
  | Readonly<{ type: 'wheel'; sample: WheelSample }>
  | Readonly<{ type: 'doubleClick'; sample: PanZoomDoubleClick }>
) &
  Readonly<{
    /**
     * The state the last step of this flow returned, also when it had ended: the wheel, the mouse and
     * the fingers share one session, and a double tap needs the first tap. `null` before the first.
     */
    previous: PanZoomState | null;
  }>;

/** A flow point that is kept under a point of the pane. */
export type PanZoomGrab = Readonly<{
  /** Where the pointer is, relative to the pane. */
  point: Readonly<XYPosition>;
  /** The flow point it holds. */
  flow: Readonly<XYPosition>;
  /** The viewport after the last step. Another object means that something else moved it. */
  viewport: Readonly<Viewport>;
}>;

/** The press of a mouse or of the first finger. */
export type PanZoomPress = Readonly<{
  pointerId: number;
  touch: boolean;
  button: number;
  /** Where it went down, relative to the browser viewport. */
  client: Readonly<XYPosition>;
  /** Whether it moved further than the threshold: its release is no click. */
  crossed: boolean;
  /** Whether it pans. Without a threshold it does before it moves. */
  dragging: boolean;
  /** 1 for a click or a tap, 2 for the second tap, 0 once there was a second finger. */
  taps: number;
}>;

/** A pointer that is down, with what it holds. */
export type PanZoomPointer = PanZoomGrab & Readonly<{ pointerId: number }>;

/** The state of the pan and zoom session of a flow. Plain data; only the session reads its fields. */
export type PanZoomState = SessionState &
  Readonly<{
    press: PanZoomPress | null;
    /** The mouse, or one or two fingers. */
    pointers: readonly PanZoomPointer[];
    /**
     * The open wheel gesture: when it ends, and what it holds while it zooms. During a press of the mouse
     * the two hold the same, as in d3-zoom.
     */
    wheel: Readonly<{ until: number; anchor: PanZoomGrab | null }> | null;
    /** Whether a move start was reported and its end was not. */
    moving: boolean;
    /** The last sample, for an end that a tick reports. */
    latest: PointerSample | WheelSample | null;
    /** The first tap of what may become a double tap. */
    tap: Readonly<{ time: number; point: Readonly<XYPosition> }> | null;
    /** When the last finger went up. */
    touchEnded: number | null;
  }>;

/**
 * What a session reports.
 *
 * - `moveStart`, `move`, `moveEnd` carry the viewport. One start and one end per movement, however many
 *   inputs take part.
 * - `paneDragging` turns on and off with a pan by mouse or pen, never by touch.
 * - `click` is a primary press or a tap that did not pan, wherever it happened.
 * - `paneContextMenu` is a press of the right button that did not pan.
 */
export type PanZoomEvent =
  | EventEffect<'moveStart' | 'move' | 'moveEnd', Readonly<Viewport>>
  | EventEffect<'paneDragging', boolean>
  | EventEffect<'click' | 'paneContextMenu', null>;

/** A viewport to show. With a duration it is a request for a transition, centred on `point`. */
export type PanZoomViewportEffect = ViewportEffect &
  Readonly<{
    /** Relative to the pane. */
    point?: Readonly<XYPosition>;
    /**
     * Ends a transition that runs, as the start of a gesture does; the viewport can be the current one
     * then. Without it, a transition that a program started during the gesture goes on, as upstream.
     */
    interrupt?: true;
  }>;

/** What a session asks of the runtime. */
export type PanZoomEffect = PanZoomViewportEffect | WakeEffect | PreventDefaultEffect | PanZoomEvent;

export type Context = SessionContext<PanZoomGeometry, PanZoomOptions>;
export type Step = SessionStep<PanZoomState, PanZoomEffect>;
type Sample = PointerSample | WheelSample;

export const idle: PanZoomState = {
  status: 'ended',
  press: null,
  pointers: [],
  wheel: null,
  moving: false,
  latest: null,
  tap: null,
  touchEnded: null,
};

export const preventDefault: PreventDefaultEffect = { type: 'preventDefault' };
export const show = (viewport: Readonly<Viewport>): PanZoomViewportEffect => ({ type: 'viewport', viewport });
export const interrupt = (viewport: Readonly<Viewport>): PanZoomViewportEffect => ({
  type: 'viewport',
  viewport,
  interrupt: true,
});
export const moved = (
  name: 'moveStart' | 'move' | 'moveEnd',
  detail: Readonly<Viewport>,
  sample: Sample | null,
): PanZoomEvent => ({ type: 'event', name, detail, sample });

export const targetOf = ({ nodeId, edgeId, noPan = false, noWheel = false }: SampleTarget): PanZoomTarget => ({
  noPan,
  noWheel,
  nodeLike: nodeId !== undefined || edgeId !== undefined,
});

/** The start of a movement, unless one is under way. */
export const begin = (state: PanZoomState, viewport: Readonly<Viewport>, sample: Sample): PanZoomEvent[] =>
  state.moving ? [] : [moved('moveStart', viewport, sample)];

export const grabAt = (point: Readonly<XYPosition>, viewport: Readonly<Viewport>): PanZoomGrab => ({
  point,
  flow: { x: (point.x - viewport.x) / viewport.zoom, y: (point.y - viewport.y) / viewport.zoom },
  viewport,
});

/** What the grab holds now: another flow point when something else moved the viewport. */
export const regrab = (grab: PanZoomGrab, viewport: Readonly<Viewport>): PanZoomGrab =>
  grab.viewport === viewport ? grab : grabAt(grab.point, viewport);

/** Shows a flow point at a point of the pane, inside the translate extent. The zoom is taken as it is. */
export function hold(
  { viewport, geometry, options }: Context,
  zoom: number,
  { point, flow }: Pick<PanZoomGrab, 'point' | 'flow'>,
): Viewport {
  return constrain(placeAt(viewport, zoom, point, flow), geometry.size, zoom, zoom, options.translateExtent);
}

/** The step of a state: its status, and the wake-up every step has to ask for again while a wheel is open. */
export function step(state: PanZoomState, effects: readonly PanZoomEffect[], time: number): Step {
  const status = state.moving ? 'active' : state.press ? 'pending' : 'ended';
  const wake: WakeEffect[] = state.wheel ? [{ type: 'wake', delay: Math.max(0, state.wheel.until - time) }] : [];
  return { state: { ...state, status }, effects: [...effects, ...wake] };
}

/** Ends the movement once nothing takes part in it any more. */
export function settle(
  state: PanZoomState,
  viewport: Readonly<Viewport>,
  sample: Sample | null,
): [PanZoomState, PanZoomEvent[]] {
  if (state.press || state.wheel) return [state, []];
  const end = state.moving ? [moved('moveEnd', viewport, sample)] : [];
  return [{ ...state, moving: false, latest: null }, end];
}
