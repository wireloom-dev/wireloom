import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { ElementRegistry } from '@wireloom/primitives';

/**
 * The element of a shown edge toolbar. It is a part of the flow of its own, so that a click on it is not a
 * click on the pane behind it, and on request it selects its edge.
 */
@Directive({ selector: 'div[wlKitEdgeToolbar]' })
export class EdgeToolbarBox {
  /** The edge of the toolbar. */
  readonly wlKitEdgeToolbar = input.required<string>();

  /** Whether a click selects the edge. */
  readonly selects = input.required<boolean>();

  constructor() {
    inject(DestroyRef).onDestroy(
      inject(ElementRegistry).register(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, () => ({
        kind: 'custom',
        name: 'wireloom:edge-toolbar',
        id: this.wlKitEdgeToolbar(),
        selectsEdge: this.selects(),
      })),
    );
  }
}
