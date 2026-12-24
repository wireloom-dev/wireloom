import { DestroyRef, inject } from '@angular/core';
import { FlowDeletion } from '../contracts';
import { DefaultFlowDeletion } from './default-flow-deletion';

/** Gives up what waits for a guard when the flow ends. The service may go on in a provider. */
export function startDeletion(): void {
  const deletion = inject(FlowDeletion);
  inject(DestroyRef).onDestroy(() => {
    if (deletion instanceof DefaultFlowDeletion) deletion.reset();
  });
}
