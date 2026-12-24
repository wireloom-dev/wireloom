import { Directive, inject, type Signal } from '@angular/core';
import type { SelectionRect } from '@wireloom/kernel';
import { SelectionState } from '../contracts';

/** The rectangle the user draws to select nodes. It places itself; the template shows it when `rect()` is set. */
@Directive({ selector: '[wlSelectionBox]', exportAs: 'wlSelectionBox', host: { class: 'wl-selection-box' } })
export class WlSelectionBox {
  /** The rectangle in pixels of the container, or `null`. */
  readonly rect: Signal<SelectionRect | null> = inject(SelectionState).rect;
}
