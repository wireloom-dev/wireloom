import { InteractionState } from '../contracts';
import { injectInFlow } from '../utils/inject-in-flow';

/** What the user is doing: dragging, connecting, selecting or moving the pane, as signals. */
export function injectInteraction(): InteractionState {
  return injectInFlow(InteractionState);
}
