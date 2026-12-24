import { inject } from '@angular/core';
import { ConnectionState } from '../contracts';
import type { FlowCommand, FlowCommandInput, FlowCommandResult } from '../types';

type CancelCommand = FlowCommand<FlowCommandInput<'connection.cancel'>, FlowCommandResult<'connection.cancel'>>;

export const cancelConnection: CancelCommand = {
  id: 'connection.cancel',
  title: 'Stop connecting',
  execute: () => {
    inject(ConnectionState).cancel();
    return undefined;
  },
  canExecute: () => {
    const state = inject(ConnectionState);
    return state.connection().inProgress || state.clickStart() !== null;
  },
};
