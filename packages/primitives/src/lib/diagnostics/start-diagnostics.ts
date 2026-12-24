import { DestroyRef, ElementRef, afterNextRender, inject } from '@angular/core';
import { errorMessages } from '@wireloom/kernel';
import { FlowDiagnostics } from '../contracts';
import { DefaultFlowDiagnostics } from './default-flow-diagnostics';

declare const ngDevMode: unknown;

/** Runs when a flow starts, in its injection context. */
export function startDiagnostics(): void {
  const diagnostics = inject(FlowDiagnostics);
  inject(DestroyRef).onDestroy(() => {
    if (diagnostics instanceof DefaultFlowDiagnostics) diagnostics.forget();
  });

  if (ngDevMode) {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender({
      read: () => {
        // A DOM without layout, as in jsdom, says nothing about the page.
        if (element.ownerDocument.documentElement.clientWidth === 0) return;
        if (element.clientWidth === 0 || element.clientHeight === 0) {
          diagnostics.report('004', errorMessages.error004());
        }
        // Every stylesheet of the library positions the element; without one the layers inside end up elsewhere.
        if (getComputedStyle(element).position === 'static') diagnostics.report('013', errorMessages.error013());
      },
    });
  }
}
