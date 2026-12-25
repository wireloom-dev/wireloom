import type { PointerSample, TargetEvent, WheelSample } from './samples';

/** The gestures the library registers. Use a name to replace or remove one with `withGestures()`. */
export type BuiltInGesture =
  | 'pinch'
  | 'reconnect'
  | 'resize'
  | 'connect'
  | 'marquee'
  | 'click-connect'
  | 'selection-drag'
  | 'node-drag'
  | 'minimap-pan'
  | 'pane-pan'
  | 'wheel-pan'
  | 'wheel-zoom'
  | 'minimap-zoom'
  | 'double-click-zoom';

/**
 * The priorities of the built-in gestures, highest first. Give a gesture of your own a number
 * between two of them to win over the lower one.
 */
export const gesturePriorities: Readonly<Record<BuiltInGesture, number>> = {
  pinch: 60,
  reconnect: 55,
  resize: 52,
  connect: 50,
  marquee: 40,
  'click-connect': 35,
  'selection-drag': 32,
  'node-drag': 30,
  'minimap-pan': 20,
  'pane-pan': 10,
  'minimap-zoom': 5,
  'wheel-pan': 2,
  'wheel-zoom': 1,
  'double-click-zoom': 0,
};

/** What a gesture can ask while it decides. Everything else comes from `inject()` in its class. */
export interface GestureContext {
  /** Every pointer that is down, with its latest sample; the one of the current sample included. */
  readonly pointers: readonly PointerSample[];
  /** The gestures that run now. */
  readonly running: readonly {
    /** The name of the gesture. */
    readonly name: string;
    /** The pointers it owns. */
    readonly pointers: readonly number[];
  }[];
}

/**
 * A gesture that owns its pointers. Every call comes synchronously from the handler of the native
 * event. Exactly one of `end`, `cancel` and `yield` is called, once, and nothing after it.
 */
export interface GestureSession {
  /**
   * An owned pointer moved.
   *
   * @param sample - where it is now
   */
  move(sample: PointerSample): void;
  /**
   * The last owned pointer came up.
   *
   * @param sample - where it came up
   */
  end(sample: PointerSample): void;
  /** Asked after `end`: whether the gesture changed nothing, so that the press is still a click. */
  isClick?(): boolean;
  /** The gesture was taken away: the browser cancelled the pointer, an element went, the flow ended. Undo it. */
  cancel(): void;
  /** Another gesture takes the pointer. Keep what has been done. Without it, `cancel` is called. */
  yield?(): void;
}

/** The answer of a gesture that wants the pointer. */
export interface GestureClaim {
  /**
   * What has to happen before the claim holds. Without it the claim holds at once. While it is
   * pending a gesture with a lower priority may still win by reaching its own threshold first.
   */
  readonly threshold?: {
    /** The pointer has moved more than this many screen pixels. */
    readonly distance?: number;
    /** The pointer has been down for this many milliseconds. */
    readonly duration?: number;
  };
  /** Further pointers the gesture takes over from the ones that own them, as a pinch does. */
  readonly adopt?: readonly number[];
  /** The claim waits for its threshold. For what a press does at once, whatever becomes of it. */
  pressed?(): void;
  /**
   * The claim holds.
   *
   * @param sample - the sample that crossed the threshold, or the one that was recognised
   * @returns the session that owns the pointer from here on
   */
  start?(sample: PointerSample): GestureSession;
  /**
   * The pointer came up before a threshold was crossed.
   *
   * @param sample - where it came up
   * @returns `true` when that was all of the click: the browser's own is then reported for no part
   */
  click?(sample: PointerSample): unknown;
}

/**
 * One way to interact with a flow. The built-in ones are written against this interface too.
 *
 * The pipeline makes one instance per flow in the injection context of the flow, so a gesture uses
 * `inject()` for the state, the options and the transactions it needs.
 *
 * @example
 * ```ts
 * class Lasso implements FlowGesture {
 *   readonly name = 'lasso';
 *   readonly priority = gesturePriorities.marquee + 5;
 *   recognize(sample: PointerSample): GestureClaim | null {
 *     return sample.target.part.kind === 'pane' ? { threshold: { distance: 1 }, start: () => new LassoSession() } : null;
 *   }
 * }
 * ```
 */
export interface FlowGesture {
  /** The name. A gesture with the name of another one replaces it. */
  readonly name: string;
  /** The gesture with the highest priority gets the pointer. See {@link gesturePriorities}. */
  readonly priority: number;
  /** The gestures that may run at the same time on other pointers, `'*'` for all. None by default. */
  readonly alongside?: readonly string[] | '*';
  /** The gestures that may take the pointer while this one runs. */
  readonly yieldsTo?: readonly string[];
  /**
   * Whether the gesture wants a pointer. Asked once, when the pointer goes down. It must not change
   * anything.
   *
   * @param sample - the pointer
   * @param context - the other pointers and gestures
   * @returns a claim, or `null`
   */
  recognize?(sample: PointerSample, context: GestureContext): GestureClaim | null;
  /**
   * The wheel turned. Gestures are asked by priority until one consumes the sample.
   *
   * @param sample - the turn
   * @param context - the other pointers and gestures
   * @returns whether the sample was consumed
   */
  wheel?(sample: WheelSample, context: GestureContext): boolean;
  /**
   * A part was clicked twice. Gestures are asked by priority until one consumes the event.
   *
   * @param event - the click and its part
   * @param context - the other pointers and gestures
   * @returns whether the event was consumed
   */
  doubleClick?(event: TargetEvent, context: GestureContext): boolean;
}

/** A class that makes a gesture. It has no constructor arguments; it uses `inject()`. */
export type FlowGestureClass = new () => FlowGesture;

/** What `withGestures()` takes: a gesture to add or replace, or the name of one to remove. */
export type GestureRegistration =
  | FlowGestureClass
  | {
      /** The gesture that must not run. */
      readonly remove: BuiltInGesture | (string & {});
    };
