import type { Provider } from '@angular/core';
import { FlowCommands } from '../../contracts';
import { DefaultFlowCommands } from './default-flow-commands';

/** The commands, for the scope of a flow. */
export function provideCommands(): Provider[] {
  return [{ provide: FlowCommands, useClass: DefaultFlowCommands }];
}
