import { Component, ViewEncapsulation } from '@angular/core';
import { WlConnectionLine } from '@wireloom/primitives';

/** The line shown while the user makes a connection. The shell renders it while there is one. Stub of WP-130. */
@Component({
  selector: 'svg[wlKitConnectionLine]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlConnectionLine],
  host: { class: 'angular-flow__connectionline angular-flow__container' },
})
export class ConnectionLine {}
