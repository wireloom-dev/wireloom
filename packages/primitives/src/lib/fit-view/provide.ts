import type { Provider } from '@angular/core';
import { FitViewController } from '../contracts';
import { DefaultFitViewController } from './default-fit-view-controller';

/** Fit view and the command `viewport.fitView`, for the scope of a flow. */
export function provideFitView(): Provider[] {
  return [{ provide: FitViewController, useClass: DefaultFitViewController }];
}
