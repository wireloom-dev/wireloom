import { Component, ViewEncapsulation } from '@angular/core';

/** The box that clips the flow. Stub of WP-103. */
@Component({
  selector: 'div[wlKitRenderer]',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__renderer angular-flow__container' },
})
export class FlowRenderer {}
