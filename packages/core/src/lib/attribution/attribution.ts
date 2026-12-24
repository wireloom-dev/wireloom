import { Component, ViewEncapsulation } from '@angular/core';

/** The link to the project. The shell leaves it out for `proOptions.hideAttribution`. Stub of WP-180. */
@Component({
  selector: 'div[wlKitAttribution]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__attribution angular-flow__panel' },
})
export class Attribution {}
