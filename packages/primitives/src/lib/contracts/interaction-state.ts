import type { Signal } from '@angular/core';

/**
 * What the user is doing.
 *
 * - **Invariant.** The flags follow from the gestures that run; nothing sets them.
 * - **Updates.** Synchronous, when a gesture starts or ends.
 * - **Server.** Nothing runs.
 */
export abstract class InteractionState {
  /** The names of the gestures that run. */
  abstract readonly active: Signal<readonly string[]>;
  /** Whether a pointer is down. */
  abstract readonly pointerDown: Signal<boolean>;
  /** Whether nodes are dragged. */
  abstract readonly dragging: Signal<boolean>;
  /** Whether a connection is made or moved. */
  abstract readonly connecting: Signal<boolean>;
  /** Whether a selection rectangle is drawn. */
  abstract readonly selecting: Signal<boolean>;
  /** Whether the pane is dragged with a mouse or a pen. Never true for touch, as upstream. */
  abstract readonly panning: Signal<boolean>;
}
