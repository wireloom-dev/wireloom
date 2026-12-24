import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { EdgesState, ElementRegistry, FlowOptions, InputPipeline, Keymap, SelectionState } from '@wireloom/primitives';

/**
 * The element of a shown edge toolbar. It is a part of the flow of its own, so that a click on it is not a
 * click on the pane behind it, and on request it selects its edge.
 */
@Directive({ selector: 'div[wlKitEdgeToolbar]' })
export class EdgeToolbarBox {
  private readonly edges = inject(EdgesState);
  private readonly selection = inject(SelectionState);
  private readonly elementsSelectable = inject(FlowOptions).get('elementsSelectable');
  private readonly adding = inject(Keymap).isActive('multi-selection');

  /** The edge of the toolbar. */
  readonly wlKitEdgeToolbar = input.required<string>();

  /** Whether a click selects the edge. */
  readonly selects = input.required<boolean>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(
      inject(ElementRegistry).register(element, () => ({
        kind: 'custom',
        name: 'wireloom:edge-toolbar',
        id: this.wlKitEdgeToolbar(),
      })),
    );
    destroyRef.onDestroy(
      inject(InputPipeline).onTarget('custom', 'click', ({ event }) => {
        // An edge may have several toolbars, so its id does not say which one was clicked.
        if (this.selects() && element.contains(event.target as Node | null)) this.select();
      }),
    );
  }

  /** As `handleEdgeSelection` of Svelte Flow. */
  private select(): void {
    const id = this.wlKitEdgeToolbar();
    const edge = this.edges.edge(id);
    if (!edge || !(edge.selectable ?? this.elementsSelectable())) return;
    this.selection.setBoxActive(false);
    if (!edge.selected) {
      if (this.adding()) this.selection.select({ edges: [id] });
      else this.selection.replace({ edges: [id] });
    } else if (this.adding()) this.selection.deselect({ edges: [id] });
  }
}
