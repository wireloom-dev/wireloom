import { DestroyRef, inject } from '@angular/core';
import { InputPipeline } from '../contracts';
import { resetWithFlow } from '../utils/reset-with-flow';
import { FocusedElement } from './focused-element';

/** Follows the focus while the flow runs, with the one listener of the input pipeline. */
export function startA11y(): void {
  const focused = inject(FocusedElement);
  inject(DestroyRef).onDestroy(
    inject(InputPipeline).onFocus((sample) => {
      focused.follow(sample);
    }),
  );
  resetWithFlow(FocusedElement, FocusedElement);
}
