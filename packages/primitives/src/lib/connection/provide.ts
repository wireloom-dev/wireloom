import type { Provider } from '@angular/core';
import { ConnectionState } from '../contracts';
import { DefaultConnectionState } from './default-connection-state';

/** The connection, the gestures `connect` and `click-connect` and the command `connection.cancel`, for the scope of a flow. */
export function provideConnection(): Provider[] {
  return [{ provide: ConnectionState, useClass: DefaultConnectionState }];
}
