import type { Provider } from '@angular/core';
import { ConnectionState } from '../contracts';
import { FLOW_BEHAVIORS, FLOW_COMMANDS, FLOW_GESTURES } from '../tokens';
import type { FlowCommand } from '../types';
import { provideBuiltIns } from '../utils/extensions';
import { cancelConnection } from './commands';
import { Connecting } from './connecting';
import { DefaultConnectionState } from './default-connection-state';
import { ClickConnect, Connect, Reconnect } from './gestures';
import { MadeConnections } from './made-connections';
import { startConnection } from './start-connection';

/** The connection, the gestures `connect`, `click-connect` and `reconnect` and the command `connection.cancel`, for the scope of a flow. */
export function provideConnection(): Provider[] {
  return [
    { provide: ConnectionState, useClass: DefaultConnectionState },
    Connecting,
    MadeConnections,
    ...provideBuiltIns(FLOW_GESTURES, Connect, ClickConnect, Reconnect),
    ...provideBuiltIns(FLOW_COMMANDS, cancelConnection as FlowCommand),
    ...provideBuiltIns(FLOW_BEHAVIORS, startConnection),
  ];
}
