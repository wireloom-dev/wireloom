import { inject } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import { Exports } from './exports';
import type { FlowExport } from './flow-export';

const missing = (): Promise<never> =>
  Promise.reject(new Error('The flow has no wlExport. Put it on <wire-loom>, or on the element with wlFlow.'));

/**
 * Makes pictures of the flow the caller is inside. It works wherever `injectFlow()` does: in a component inside the
 * flow, beside it in `<wl-flow-provider>`, and in the component that has the flow in its template with
 * `provideFlow()`.
 *
 * As long as the flow has no `wlExport`, the promises are rejected.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * @Component({
 *   selector: 'app-export-button',
 *   template: `<button type="button" (click)="save()">Export</button>`,
 * })
 * class ExportButton {
 *   private readonly export = injectExport();
 *
 *   protected async save(): Promise<void> {
 *     const { blob, problems } = await this.export.toPng({ background: 'white', pixelRatio: 2 });
 *   }
 * }
 * ```
 */
export function injectExport(): FlowExport {
  const found = inject(Exports).of(injectFlowRuntime().commands);
  return {
    toSvg: (options) => found()?.toSvg(options) ?? missing(),
    toPng: (options) => found()?.toPng(options) ?? missing(),
  };
}
