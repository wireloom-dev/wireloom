import { Component, ViewEncapsulation } from '@angular/core';
import { WlPortal } from '@wireloom/primitives';

/**
 * Renders its content above the edges, as HTML, from inside an edge. The content moves and zooms
 * with the flow; place it with a transform in flow coordinates.
 */
@Component({
  selector: 'wl-edge-label-renderer',
  imports: [WlPortal],
  template: `<ng-container *wlPortal="'edge-labels'"><ng-content /></ng-container>`,
  encapsulation: ViewEncapsulation.None,
})
export class EdgeLabelRenderer {}
