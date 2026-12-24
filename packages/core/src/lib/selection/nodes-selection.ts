import { Component, ViewEncapsulation } from '@angular/core';
import { WlNodesSelection } from '@wireloom/primitives';

/** The box around the selected nodes. The shell renders it while it is active. Stub of WP-140. */
@Component({
  selector: 'div[wlKitNodesSelection]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlNodesSelection],
  host: { class: 'angular-flow__nodesselection angular-flow__container' },
})
export class NodesSelection {}
