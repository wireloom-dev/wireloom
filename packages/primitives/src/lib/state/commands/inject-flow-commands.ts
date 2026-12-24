import { FlowCommands } from '../../contracts';
import type { FlowCommandRunner } from '../../types';
import { injectInFlow } from '../../utils/inject-in-flow';

/**
 * Runs the commands of the flow the caller is inside.
 *
 * @example
 * ```ts
 * readonly commands = injectFlowCommands();
 * readonly canZoomIn = this.commands.canExecute('viewport.zoomIn');
 * ```
 */
export function injectFlowCommands(): FlowCommandRunner {
  return injectInFlow(FlowCommands);
}
