import { DestroyRef, Directive, ElementRef, inject, type Signal } from '@angular/core';
import { ElementRegistry } from '../contracts';
import { injectPaneState } from './pane-state';

/**
 * The surface behind the nodes. Dragging it moves the viewport or selects, and its clicks are the ones of the
 * pane. Once a flow has a pane, what is beside it does neither.
 *
 * For styling, the element has the class `selection` while a drag draws a selection rectangle; nothing reads it.
 *
 * Needs `primitives.css`, or the stylesheet of the kit.
 *
 * @example
 * ```html
 * <div wlFlow (paneClick)="close()">
 *   <div wlPane>
 *     <div wlViewport><!-- nodes and edges --></div>
 *   </div>
 * </div>
 * ```
 */
@Directive({
  selector: '[wlPane]',
  exportAs: 'wlPane',
  host: { class: 'wl-pane', '[class.selection]': 'selecting()' },
})
export class WlPane {
  private readonly state = injectPaneState();

  /** Whether a drag with the primary button moves the viewport. */
  readonly draggable: Signal<boolean> = this.state.draggable;

  /** Whether the user moves the viewport with a mouse or a pen now. */
  readonly dragging: Signal<boolean> = this.state.dragging;

  /** Whether a drag draws a selection rectangle, or does now. */
  readonly selecting: Signal<boolean> = this.state.selecting;

  constructor() {
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(inject(ElementRegistry).register(element, { kind: 'pane' }));
  }
}
