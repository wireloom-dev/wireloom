import { computed, inject } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import type { FlowPersistence } from './flow-persistence';
import { Persistences } from './persistences';

const no = (): Promise<boolean> => Promise.resolve(false);

/**
 * Saves and restores the flow the caller is inside. It works wherever `injectFlow()` does: in a component inside the
 * flow, beside it in `<wl-flow-provider>`, and in the component that has the flow in its template with
 * `provideFlow()`.
 *
 * As long as the flow has no `wlPersistence`, nothing is saved and nothing is restored.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * @Component({
 *   selector: 'app-save-state',
 *   template: `
 *     @if (persistence.error(); as error) {
 *       Not saved: {{ error.message }}
 *     } @else {
 *       {{ persistence.unsaved() ? 'Saving …' : 'Saved' }}
 *     }
 *   `,
 * })
 * class SaveState {
 *   protected readonly persistence = injectPersistence();
 * }
 * ```
 */
export function injectPersistence(): FlowPersistence {
  const found = inject(Persistences).of(injectFlowRuntime().commands);
  return {
    loading: computed(() => found()?.loading() ?? false),
    unsaved: computed(() => found()?.unsaved() ?? false),
    error: computed(() => found()?.error()),
    save: () => found()?.save() ?? no(),
    saveSoon: () => {
      found()?.saveSoon();
    },
    restore: (options) => found()?.restore(options) ?? no(),
    remove: () => found()?.remove() ?? no(),
  };
}
