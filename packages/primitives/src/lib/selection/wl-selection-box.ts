import { Directive, inject, type Signal } from '@angular/core';
import type { SelectionRect } from '@wireloom/kernel';
import { SelectionState } from '../contracts';
import { translate } from '../utils/transform';

/**
 * The rectangle the user draws to select nodes. It places itself; the template shows it when `rect()` is set.
 * Put it into the pane, behind the element with `wlViewport`.
 *
 * @example
 * ```html
 * <div wlSelectionBox #box="wlSelectionBox" [hidden]="!box.rect()"></div>
 * ```
 */
@Directive({
  selector: '[wlSelectionBox]',
  exportAs: 'wlSelectionBox',
  host: {
    class: 'wl-selection-box',
    '[style.width.px]': 'rect()?.width',
    '[style.height.px]': 'rect()?.height',
    '[style.transform]': 'transform()',
  },
})
export class WlSelectionBox {
  /** The rectangle in pixels of the container, or `null`. */
  readonly rect: Signal<SelectionRect | null> = inject(SelectionState).rect;

  /** Where the rectangle is. */
  protected transform(): string | null {
    const rect = this.rect();
    return rect && translate(rect);
  }
}
