import { DestroyRef, Directive, ElementRef, inject, type Signal } from '@angular/core';
import type { Viewport } from '@wireloom/kernel';
import { ViewportState } from '../contracts';

/**
 * The layer that moves and zooms: nodes, edges and everything in flow coordinates are inside it.
 * It is the only element with the transform of the viewport.
 *
 * The transform is written to the element in the handler of the event that moves the viewport. It is
 * no binding: one that followed the viewport would refresh the view around this element, with all that
 * is in it, at every step of a drag.
 *
 * @example
 * ```html
 * <div wlFlow>
 *   <div wlViewport><!-- what moves and zooms --></div>
 * </div>
 * ```
 */
@Directive({
  selector: '[wlViewport]',
  exportAs: 'wlViewport',
  host: { class: 'wl-viewport' },
})
export class WlViewport {
  /** The viewport this layer shows. */
  readonly viewport: Signal<Viewport> = inject(ViewportState).viewport;

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(inject(ViewportState).attachElement(element));
  }
}
