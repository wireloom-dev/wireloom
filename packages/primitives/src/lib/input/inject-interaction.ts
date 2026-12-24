import { inject } from '@angular/core';
import { InteractionState } from '../contracts';

/** What the user is doing: dragging, connecting, selecting or moving the pane, as signals. */
export function injectInteraction(): InteractionState {
  return inject(InteractionState);
}
