import { computed, inject } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import { Collabs } from './collabs';
import type { FlowCollab } from './flow-collab';

/**
 * The collaboration of the flow the caller is inside. It works wherever `injectFlow()` does: in a component inside the
 * flow, beside it in `<wl-flow-provider>`, and in the component that has the flow in its template with
 * `provideFlow()`.
 *
 * As long as the flow has no `wlCollab`, nobody else is there and nothing is shared.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * @Component({
 *   selector: 'app-who-is-there',
 *   template: `
 *     @for (person of collab.participants(); track person.clientId) {
 *       <li>{{ person.name || 'Somebody' }}</li>
 *     }
 *   `,
 * })
 * class WhoIsThere {
 *   protected readonly collab = injectCollab();
 * }
 * ```
 */
export function injectCollab(): FlowCollab {
  const found = inject(Collabs).of(injectFlowRuntime().commands);
  return {
    participants: computed(() => found()?.participants() ?? []),
    publish: () => {
      found()?.publish();
    },
  };
}
