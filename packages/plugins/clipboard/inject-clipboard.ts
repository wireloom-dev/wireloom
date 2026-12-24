import { computed, inject } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import { Clipboards } from './clipboards';
import type { ClipboardResult, FlowClipboard } from './flow-clipboard';

const nothing: Promise<ClipboardResult> = Promise.resolve({ nodes: [], edges: [] });

/**
 * The clipboard of the flow the caller is inside. It works wherever `injectFlow()` does: in a component inside the
 * flow, beside it in `<wl-flow-provider>`, and in the component that has the flow in its template with
 * `provideFlow()`.
 *
 * As long as the flow has no `wlClipboard`, nothing is copied and nothing is pasted.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * @Component({
 *   selector: 'app-copy-button',
 *   template: `<button type="button" [disabled]="!clipboard.canCopy()" (click)="clipboard.copy()">Copy</button>`,
 * })
 * class CopyButton {
 *   protected readonly clipboard = injectClipboard();
 * }
 * ```
 */
export function injectClipboard(): FlowClipboard {
  const clipboard = inject(Clipboards).of(injectFlowRuntime().commands);
  return {
    canCopy: computed(() => clipboard()?.canCopy() ?? false),
    canPaste: computed(() => clipboard()?.canPaste() ?? false),
    copy: () => clipboard()?.copy() ?? nothing,
    cut: () => clipboard()?.cut() ?? nothing,
    paste: (options) => clipboard()?.paste(options) ?? nothing,
    duplicate: () => clipboard()?.duplicate() ?? nothing,
  };
}
