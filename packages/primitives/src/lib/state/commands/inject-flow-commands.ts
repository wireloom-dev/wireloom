import { inject } from '@angular/core';
import { FlowCommands } from '../../contracts';
import type { FlowCommandRunner } from '../../types';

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
  return inject(FlowCommands);
}
