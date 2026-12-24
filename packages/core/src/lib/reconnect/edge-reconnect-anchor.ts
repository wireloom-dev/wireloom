import { Component, ViewEncapsulation, input, model, numberAttribute } from '@angular/core';
import type { HandleType, XYPosition } from '@wireloom/kernel';
import { toOptionalNumber, type NumberInput } from '@wireloom/primitives';

/** An area at one end of a custom edge that can be dragged to another handle. Stub of WP-131. */
@Component({
  selector: 'wl-edge-reconnect-anchor',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class EdgeReconnectAnchor {
  /** The end of the edge that moves. */
  readonly type = input.required<HandleType>();

  /** The centre in flow coordinates. The end of the edge by default. */
  readonly position = input<XYPosition>();

  /**
   * The width and the height in pixels.
   *
   * @default 25
   */
  readonly size = input(25, { transform: numberAttribute });

  /** How many pixels the pointer moves before the end does. The option `connectionDragThreshold` by default. */
  readonly dragThreshold = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** Whether this end is being moved. */
  readonly reconnecting = model(false);
}
