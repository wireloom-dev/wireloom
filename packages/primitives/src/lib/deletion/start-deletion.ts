import { FlowDeletion } from '../contracts';
import { resetWithFlow } from '../utils/reset-with-flow';
import { DefaultFlowDeletion } from './default-flow-deletion';

/** Gives up what waits for a guard when the flow ends. */
export function startDeletion(): void {
  resetWithFlow(FlowDeletion, DefaultFlowDeletion);
}
