import { Component, ViewEncapsulation, booleanAttribute, input, numberAttribute } from '@angular/core';

/**
 * Content at a point of an edge that keeps its size when the viewport is zoomed.
 *
 * @example
 * ```html
 * <wl-edge-toolbar [x]="path().labelX" [y]="path().labelY"><button>Remove</button></wl-edge-toolbar>
 * ```
 */
@Component({
  selector: 'wl-edge-toolbar',
  template: '<ng-template><ng-content /></ng-template>',
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: contents' },
})
export class EdgeToolbar {
  /** The edge. The edge around the toolbar by default. */
  readonly edgeId = input<string>();

  /** The point in flow coordinates. */
  readonly x = input.required({ transform: numberAttribute });

  /** The point in flow coordinates. */
  readonly y = input.required({ transform: numberAttribute });

  /** Whether the toolbar is there. By default it is while its edge is selected. */
  readonly isVisible = input<boolean>();

  /**
   * Which side of the toolbar is at `x`.
   *
   * @default 'center'
   */
  readonly alignX = input<'left' | 'center' | 'right'>('center');

  /**
   * Which side of the toolbar is at `y`.
   *
   * @default 'center'
   */
  readonly alignY = input<'top' | 'center' | 'bottom'>('center');

  /**
   * Whether a click in the toolbar selects the edge.
   *
   * @default false
   */
  readonly selectEdgeOnClick = input(false, { transform: booleanAttribute });
}
