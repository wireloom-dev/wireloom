import { Directive, input, model } from '@angular/core';
import type { HandleType } from '@wireloom/kernel';
import type { NumberInput } from '../types';
import { toOptionalNumber } from '../utils/coerce';

/** The area at one end of an edge that can be dragged to another handle. It is used inside an edge. */
@Directive({
  selector: '[wlReconnectAnchor]',
  exportAs: 'wlReconnectAnchor',
  host: { class: 'wl-reconnect-anchor' },
})
export class WlReconnectAnchor {
  /** The end of the edge that moves. */
  readonly type = input.required<HandleType>();

  /** How many pixels the pointer moves before the end does. The option `connectionDragThreshold` by default. */
  readonly dragThreshold = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** Whether this end is being moved. Written by the gesture. */
  readonly reconnecting = model(false);
}
