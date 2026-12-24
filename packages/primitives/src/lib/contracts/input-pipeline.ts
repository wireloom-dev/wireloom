import type { XYPosition } from '@wireloom/kernel';
import type {
  FlowGesture,
  FlowPartKind,
  FlowTarget,
  FocusSample,
  KeySample,
  PointerSample,
  TargetEvent,
  TargetEventType,
  Unregister,
  WheelSample,
} from '../types';

/**
 * The input of a flow: one set of listeners for all nodes and edges.
 *
 * - **Invariant.** Nothing else in the library listens to pointers or the wheel. Keys come from the
 *   shared `KeyEvents` in `utils/`, which `injectKeyPress()` uses without a flow. A pointer
 *   belongs to at most one gesture. Everything stops when the flow is destroyed: sessions are
 *   cancelled, listeners go.
 * - **Updates.** Synchronous, in the handler of the native event.
 * - **Server.** Never attached. Registering is allowed and has no effect.
 */
export abstract class InputPipeline {
  /**
   * Starts to listen. `wlFlow` calls it once, after the first render in the browser.
   *
   * @param root - the element of the flow
   */
  abstract attach(root: HTMLElement): Unregister;

  /**
   * Adds a gesture while the flow runs, for a part that comes and goes such as the minimap.
   * `withGestures()` does it for all flows of an injector, and has the last word: a name it has
   * replaced or removed is not taken by a gesture that is added here.
   *
   * @param gesture - the gesture; a built-in one with the same name is replaced until this one goes
   */
  abstract addGesture(gesture: FlowGesture): Unregister;

  /**
   * Hears what happens to a kind of part. The handlers run after the gestures; a click that ended a
   * drag or a connection is not reported.
   *
   * @param kind - the kind of part; an event inside a node is reported for the node, whatever it hit
   * @param type - what happens
   * @param handler - receives the event
   */
  abstract onTarget(kind: FlowPartKind, type: TargetEventType, handler: (event: TargetEvent) => void): Unregister;

  /**
   * Hears keys, from where the option `keyScope` says. For the `Keymap`; an action is a binding to a
   * command instead.
   *
   * @param handler - receives each press and release, and `null` when all keys have to be
   *   forgotten because the window lost the focus or a context menu opened
   */
  abstract onKey(handler: (sample: KeySample | null) => void): Unregister;

  /**
   * Hears where the focus goes inside the flow, with one listener for all nodes and edges.
   *
   * @param handler - receives the part with the focus, or `null` when the focus left the flow
   */
  abstract onFocus(handler: (event: FocusSample | null) => void): Unregister;

  /**
   * What is at a point now, whatever captured the pointer.
   *
   * @param client - a point of the browser window
   */
  abstract hitTest(client: Readonly<XYPosition>): FlowTarget;

  /**
   * Handles a click from before the hydration, which Angular repeats for its own listeners only. `wlFlow` has
   * such a listener and passes every click on.
   *
   * @param event - a click; one that is not repeated is ignored, because the pipeline hears it itself
   */
  abstract replay(event: MouseEvent): void;

  /**
   * Handles a sample as if it came from the browser. For the sample driver of tests, so a production build
   * leaves it out: it does nothing there.
   *
   * @param sample - what happens
   */
  abstract dispatch(sample: PointerSample | WheelSample | KeySample): void;
}
