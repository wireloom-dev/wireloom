import { DestroyRef, Directive, ElementRef, afterRenderEffect, computed, inject, type Signal } from '@angular/core';
import { getSelectionBounds, type Rect } from '@wireloom/kernel';
import { ElementRegistry, FlowOptions, NodesState, SelectionState, ViewportState } from '../contracts';

/**
 * The box around the selected nodes. Dragging it drags them. It places itself; the template shows it when
 * `active()`. Put it into the pane, behind the element with `wlViewport`.
 *
 * It takes the focus when it appears, for the arrow keys, unless `disableKeyboardA11y` is set.
 *
 * @example
 * ```html
 * <div wlNodesSelection #box="wlNodesSelection" [hidden]="!box.active()"></div>
 * ```
 */
@Directive({
  selector: '[wlNodesSelection]',
  exportAs: 'wlNodesSelection',
  host: {
    class: 'wl-nodes-selection',
    style: 'position: absolute; top: 0; left: 0; transform-origin: 0 0',
    '[style.width.px]': 'bounds()?.width',
    '[style.height.px]': 'bounds()?.height',
    '[style.transform]': 'transform()',
    '[attr.tabindex]': 'withoutKeyboard() ? null : -1',
  },
})
export class WlNodesSelection {
  private readonly nodes = inject(NodesState);
  private readonly viewport = inject(ViewportState).viewport;

  /** Whether the box is shown. */
  readonly active: Signal<boolean> = inject(SelectionState).boxActive;

  /** The rectangle around the selected nodes in flow coordinates, or `null` when none is selected. */
  readonly bounds: Signal<Rect | null> = computed(() => {
    const nodes = this.nodes.selectedIds().flatMap((id) => this.nodes.internalNode(id) ?? []);
    return nodes.length > 0 ? getSelectionBounds(nodes) : null;
  });

  /** Whether the flow leaves the keyboard alone. */
  protected readonly withoutKeyboard = inject(FlowOptions).get('disableKeyboardA11y');

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(inject(ElementRegistry).register(element, { kind: 'nodes-selection' }));
    afterRenderEffect(() => {
      if (this.active() && !this.withoutKeyboard()) element.focus({ preventScroll: true });
    });
  }

  /** Where the box is: the viewport, and then the place in the flow. */
  protected transform(): string | null {
    const bounds = this.bounds();
    if (!bounds) return null;
    const { x, y, zoom } = this.viewport();
    const move = (to: { x: number; y: number }): string => `translate(${to.x.toString()}px, ${to.y.toString()}px)`;
    return `${move({ x, y })} scale(${zoom.toString()}) ${move(bounds)}`;
  }
}
