import type { Provider } from '@angular/core';
import { FlowDeletion } from '../contracts';
import { FLOW_BEHAVIORS, FLOW_COMMANDS } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { deleteSelection } from './commands';
import { DefaultFlowDeletion } from './default-flow-deletion';
import { startDeletion } from './start-deletion';

/** Deletion and the command `selection.delete`, for the scope of a flow. */
export function provideDeletion(): Provider[] {
  return [
    { provide: FlowDeletion, useClass: DefaultFlowDeletion },
    ...provideBuiltIn(FLOW_COMMANDS, () => deleteSelection as FlowCommand),
    ...provideBuiltIn(FLOW_BEHAVIORS, () => startDeletion),
  ];
}
