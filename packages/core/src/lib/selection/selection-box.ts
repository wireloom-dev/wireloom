import { Component, ViewEncapsulation } from '@angular/core';
import { WlSelectionBox } from '@wireloom/primitives';

/** The rectangle the user draws, with the classes of upstream. The shell renders it while there is one. */
@Component({
  selector: 'div[wlKitSelectionBox]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlSelectionBox],
  host: { class: 'angular-flow__selection angular-flow__container' },
})
export class SelectionBox {}
