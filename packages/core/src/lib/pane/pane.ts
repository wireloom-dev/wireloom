import { Component, ViewEncapsulation } from '@angular/core';
import { WlPane } from '@wireloom/primitives';

/** The surface behind the nodes. Stub of WP-140. */
@Component({
  selector: 'div[wlKitPane]',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlPane],
  // The box is inline, as upstream's `containerStyle`: the stylesheet has no rule for it.
  host: { class: 'angular-flow__pane', style: 'position: absolute; width: 100%; height: 100%; top: 0; left: 0' },
})
export class Pane {}
