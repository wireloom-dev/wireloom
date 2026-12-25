import { DestroyRef, Directive, ElementRef, booleanAttribute, computed, inject, input } from '@angular/core';
import { EdgesState, ElementRegistry, injectEdgeContext } from '@wireloom/primitives';

/** The element of an edge label in its layer. It selects the edge by the rules of a click on the edge itself. */
@Directive({
  selector: 'div[wlKitEdgeLabel]',
  host: {
    class: 'angular-flow__edge-label',
    '[style.cursor]': "wlKitEdgeLabel() ? 'pointer' : null",
    '[style.z-index]': 'zIndex()',
  },
})
export class EdgeLabelBox {
  private readonly edge = injectEdgeContext();
  private readonly edges = inject(EdgesState);

  /** Whether a click selects the edge. */
  readonly wlKitEdgeLabel = input.required({ transform: booleanAttribute });

  /** The label is stacked like its edge. */
  protected readonly zIndex = computed(() => this.edges.zIndex(this.edge.id()));

  constructor() {
    // A part of its own and not `edge`: that is the element of the edge, which gets the focus. As a
    // part it is also no longer the pane behind it, so a click on it is not a click on the pane.
    inject(DestroyRef).onDestroy(
      inject(ElementRegistry).register(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, () => ({
        kind: 'custom',
        name: 'wireloom:edge-label',
        id: this.edge.id(),
        selectsEdge: this.wlKitEdgeLabel(),
      })),
    );
  }
}
