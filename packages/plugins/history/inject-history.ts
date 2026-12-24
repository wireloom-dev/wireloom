import { computed, inject } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import type { FlowHistory } from './flow-history';
import { Histories } from './histories';

/**
 * The history of the flow the caller is inside. It works wherever `injectFlow()` does: in a component inside the
 * flow, beside it in `<wl-flow-provider>`, and in the component that has the flow in its template with
 * `provideFlow()`.
 *
 * As long as the flow has no `wlHistory`, there is nothing to undo.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * @Component({
 *   selector: 'app-undo-button',
 *   template: `<button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">Undo</button>`,
 * })
 * class UndoButton {
 *   protected readonly history = injectHistory();
 * }
 * ```
 */
export function injectHistory(): FlowHistory {
  const history = inject(Histories).of(injectFlowRuntime().commands);
  return {
    canUndo: computed(() => history()?.canUndo() ?? false),
    canRedo: computed(() => history()?.canRedo() ?? false),
    undo: () => history()?.undo() ?? false,
    redo: () => history()?.redo() ?? false,
    clear: () => {
      history()?.clear();
    },
  };
}
