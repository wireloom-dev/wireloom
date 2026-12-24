import { Component, ViewEncapsulation } from '@angular/core';
import { ENTITY_ORIGIN, WlEdge } from '@wireloom/primitives';

/** The `g` element of one edge, around the look of its type. Stub of WP-120. */
@Component({
  selector: 'g[wlKitEdge]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [{ directive: WlEdge, inputs: ['id'] }],
  // The array defines the edge; the directive only shows it.
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  host: { class: 'angular-flow__edge' },
})
export class EdgeWrapper {}
