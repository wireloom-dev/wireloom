import { Component, ViewEncapsulation } from '@angular/core';
import { WlViewport } from '@wireloom/primitives';

/** The layer that moves and zooms. Stub of WP-103. */
@Component({
  selector: 'div[wlKitViewport]',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlViewport],
  host: { class: 'angular-flow__viewport xyflow__viewport angular-flow__container' },
})
export class FlowViewport {}
