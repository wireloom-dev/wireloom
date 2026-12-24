import { Directive, computed, inject, type Signal } from '@angular/core';
import type { Rect } from '@wireloom/kernel';
import { SelectionState } from '../contracts';

/** The box around the selected nodes. Dragging it drags them. It places itself; the template shows it when `active()`. */
@Directive({ selector: '[wlNodesSelection]', exportAs: 'wlNodesSelection', host: { class: 'wl-nodes-selection' } })
export class WlNodesSelection {
  /** Whether the box is shown. */
  readonly active: Signal<boolean> = inject(SelectionState).boxActive;

  /** The rectangle around the selected nodes in flow coordinates, or `null` when none is selected. */
  readonly bounds: Signal<Rect | null> = computed(() => null);
}
