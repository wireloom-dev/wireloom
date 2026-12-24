import { Component, ViewEncapsulation } from '@angular/core';
import { WlEdgeLayer } from '@wireloom/primitives';

/** The edges of the arrays, one `svg` each, and the markers they use. Stub of WP-120. */
@Component({
  selector: 'div[wlKitEdges]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlEdgeLayer],
  host: { class: 'angular-flow__edges' },
})
export class EdgeRenderer {}
