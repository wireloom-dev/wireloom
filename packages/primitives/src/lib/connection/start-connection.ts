import { resetWithFlow } from '../utils/reset-with-flow';
import { Connecting } from './connecting';
import { MadeConnections } from './made-connections';

/** Ends the connection with the flow, then what waits for a guard. */
export function startConnection(): void {
  resetWithFlow(Connecting, Connecting);
  resetWithFlow(MadeConnections, MadeConnections);
}
