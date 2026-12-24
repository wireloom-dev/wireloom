import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, PLATFORM_ID, effect, inject } from '@angular/core';
import { FitViewController } from '../contracts';
import { DefaultFitViewController } from './default-fit-view-controller';

/** Runs when a flow starts, in its injection context. */
export function startFitView(): void {
  const controller = inject(FitViewController);
  // Another implementation does this itself.
  if (!(controller instanceof DefaultFitViewController)) return;
  inject(DestroyRef).onDestroy(() => {
    controller.reset();
  });
  // Nothing is measured on the server.
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
  effect(() => {
    if (controller.ready()) controller.run();
  });
}
