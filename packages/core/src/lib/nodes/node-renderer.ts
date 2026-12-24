import { Component, ViewEncapsulation } from '@angular/core';

/** The nodes of the arrays, one `NodeWrapper` each. Stub of WP-110. */
@Component({
  selector: 'div[wlKitNodes]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__nodes angular-flow__container' },
})
export class NodeRenderer {}
