import { Component, ViewEncapsulation, input } from '@angular/core';
import { WlPortal } from '@wireloom/primitives';

/**
 * Renders its content in flow coordinates, above or below the nodes. It works wherever the flow can
 * be injected: in a node, in a panel, or next to the flow inside `<wl-flow-provider>`.
 *
 * A `@defer` with a `hydrate` trigger between the flow and this component is not supported; see
 * `WlPortal`.
 *
 * @example
 * ```html
 * <wl-viewport-portal>
 *   <div style="position: absolute; transform: translate(100px, 100px)">At [100, 100] of the flow</div>
 * </wl-viewport-portal>
 * ```
 */
@Component({
  selector: 'wl-viewport-portal',
  imports: [WlPortal],
  template: `<ng-container *wlPortal="target() === 'back' ? 'viewport-back' : 'viewport-front'"
    ><ng-content
  /></ng-container>`,
  encapsulation: ViewEncapsulation.None,
  // The element stays where it is written and is empty.
  host: { style: 'display: none' },
})
export class ViewportPortal {
  /**
   * Whether the content is above the nodes or below the edges.
   *
   * @default 'front'
   */
  readonly target = input<'front' | 'back'>('front');
}
