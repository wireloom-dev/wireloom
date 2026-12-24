import type { Provider } from '@angular/core';
import { FitViewController } from '../contracts';
import { FLOW_BEHAVIORS, FLOW_COMMANDS } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { fitView } from './commands';
import { DefaultFitViewController } from './default-fit-view-controller';
import { startFitView } from './start-fit-view';

/** Fit view and the command `viewport.fitView`, for the scope of a flow. */
export function provideFitView(): Provider[] {
  return [
    { provide: FitViewController, useClass: DefaultFitViewController },
    ...provideBuiltIn(FLOW_COMMANDS, () => fitView as FlowCommand),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startFitView),
  ];
}
