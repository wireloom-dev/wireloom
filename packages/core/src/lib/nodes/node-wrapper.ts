import { Component, ViewEncapsulation } from '@angular/core';
import { ENTITY_ORIGIN, WlNode } from '@wireloom/primitives';

/** The element of one node, around the look of its type. Stub of WP-110. */
@Component({
  selector: 'div[wlKitNode]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [{ directive: WlNode, inputs: ['id'] }],
  // The array defines the node; the directive only shows it.
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  host: { class: 'angular-flow__node' },
})
export class NodeWrapper {}
