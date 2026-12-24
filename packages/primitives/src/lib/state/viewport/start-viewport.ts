import { ViewportState } from '../../contracts';
import { resetWithFlow } from '../../utils/reset-with-flow';
import { DefaultViewportState } from './default-viewport-state';

/** Runs when a flow starts. Under a provider the next flow starts at its own viewport. */
export function startViewport(): void {
  resetWithFlow(ViewportState, DefaultViewportState);
}
