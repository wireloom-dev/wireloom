import { Component, ViewEncapsulation } from '@angular/core';
import { WlPane } from '@wireloom/primitives';

/** The surface behind the nodes. Stub of WP-140. */
@Component({
  selector: 'div[wlKitPane]',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlPane],
  host: { class: 'angular-flow__pane' },
})
export class Pane {}
