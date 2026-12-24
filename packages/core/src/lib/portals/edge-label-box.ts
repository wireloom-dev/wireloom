import { DestroyRef, Directive, ElementRef, booleanAttribute, computed, inject, input } from '@angular/core';
import {
  EdgesState,
  ElementRegistry,
  FlowOptions,
  InputPipeline,
  Keymap,
  SelectionState,
  injectEdgeContext,
  type TargetEvent,
} from '@wireloom/primitives';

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
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly edge = injectEdgeContext();
  private readonly edges = inject(EdgesState);
  private readonly selection = inject(SelectionState);
  private readonly elementsSelectable = inject(FlowOptions).get('elementsSelectable');
  private readonly adding = inject(Keymap).isActive('multi-selection');

  /** Whether a click selects the edge. */
  readonly wlKitEdgeLabel = input.required({ transform: booleanAttribute });

  /** The label is stacked like its edge. */
  protected readonly zIndex = computed(() => this.edges.zIndex(this.edge.id()));

  constructor() {
    const destroyRef = inject(DestroyRef);
    // A part of its own and not `edge`: that is the element of the edge, which gets the focus. As a
    // part it is also no longer the pane behind it, so a click on it is not a click on the pane.
    destroyRef.onDestroy(
      inject(ElementRegistry).register(this.element, () => ({
        kind: 'custom',
        name: 'wireloom:edge-label',
        id: this.edge.id(),
      })),
    );
    destroyRef.onDestroy(
      inject(InputPipeline).onTarget('custom', 'click', (event) => {
        if (this.wlKitEdgeLabel() && this.isHit(event)) this.select();
      }),
    );
  }

  /** An edge may have several labels, so its id does not say which one was clicked. */
  private isHit({ event }: TargetEvent): boolean {
    return this.element.contains(event.target as Node | null);
  }

  /** As `handleEdgeSelection` of Svelte Flow. */
  private select(): void {
    const id = this.edge.id();
    const edge = this.edges.edge(id);
    if (!edge || !(edge.selectable ?? this.elementsSelectable())) return;
    this.selection.setBoxActive(false);
    if (!edge.selected) {
      if (this.adding()) this.selection.select({ edges: [id] });
      else this.selection.replace({ edges: [id] });
    } else if (this.adding()) this.selection.deselect({ edges: [id] });
  }
}
