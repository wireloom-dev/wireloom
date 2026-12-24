import { DestroyRef, inject } from '@angular/core';
import { Connecting } from './connecting';
import { MadeConnections } from './made-connections';

/** Ends the connection with the flow. The services may go on in a provider. */
export function startConnection(): void {
  const connecting = inject(Connecting);
  const made = inject(MadeConnections);
  inject(DestroyRef).onDestroy(() => {
    connecting.reset();
    made.reset();
  });
}
