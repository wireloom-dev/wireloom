import { Component, ViewEncapsulation } from '@angular/core';
import { WlPortal } from '@wireloom/primitives';

/**
 * Renders its content above the edges, as HTML, from inside an edge. The content moves and zooms
 * with the flow; place it with a transform in flow coordinates.
 *
 * The layer lets the pointer through. Content that reacts to it needs `pointer-events: all`, and
 * `wlNoPan` when a press on it must not pan the flow.
 *
 * Write it at the top level of the template of an edge, not inside an `svg:` element. A `@defer`
 * with a `hydrate` trigger around it, inside the edge, is not supported; see `WlPortal`.
 *
 * @example
 * ```html
 * <svg:g wlBaseEdge [path]="path()" />
 * <wl-edge-label-renderer>
 *   <div style="position: absolute" [style.transform]="transform()">{{ data().label }}</div>
 * </wl-edge-label-renderer>
 * ```
 */
@Component({
  selector: 'wl-edge-label-renderer',
  imports: [WlPortal],
  template: `<ng-container *wlPortal="'edge-labels'"><ng-content /></ng-container>`,
  encapsulation: ViewEncapsulation.None,
  // The element stays where it is written and is empty.
  host: { style: 'display: none' },
})
export class EdgeLabelRenderer {}
