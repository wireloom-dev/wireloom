import { Directive, ElementRef, inject, type Signal } from '@angular/core';
import type { Viewport } from '@wireloom/kernel';
import { ViewportState } from '../contracts';

/**
 * The layer that moves and zooms: nodes, edges and everything in flow coordinates are inside it.
 * It is the only one that writes the transform.
 */
@Directive({
  selector: '[wlViewport]',
  exportAs: 'wlViewport',
  host: { class: 'wl-viewport' },
})
export class WlViewport {
  /** The element, for the state that writes the transform. */
  protected readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** The viewport this layer shows. */
  readonly viewport: Signal<Viewport> = inject(ViewportState).viewport;
}
