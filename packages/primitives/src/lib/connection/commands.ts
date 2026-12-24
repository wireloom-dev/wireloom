import { inject } from '@angular/core';
import { ConnectionState } from '../contracts';
import type { FlowCommand, FlowCommandInput, FlowCommandResult } from '../types';

type CancelCommand = FlowCommand<FlowCommandInput<'connection.cancel'>, FlowCommandResult<'connection.cancel'>>;

export const cancelConnection: CancelCommand = {
  id: 'connection.cancel',
  execute: () => {
    inject(ConnectionState).cancel();
    return undefined;
  },
  canExecute: () => {
    const state = inject(ConnectionState);
    return state.connection().inProgress || state.clickStart() !== null;
  },
  tool: {
    title: 'Stop connecting',
    description:
      'Gives up the connection the user is making right now, whether it is dragged from a handle or waits for the ' +
      'second click. No edge is added and no existing edge changes. It can only run while the user is making a ' +
      'connection; it does not remove edges. It takes no input and returns nothing.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    readOnly: false,
    consequential: false,
    untrustedContent: false,
  },
};
