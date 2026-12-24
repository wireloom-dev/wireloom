import { Component, ViewEncapsulation, inject } from '@angular/core';
import { WlPane } from '@wireloom/primitives';

/** The surface behind the nodes, with the classes of upstream. */
@Component({
  selector: 'div[wlKitPane]',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [WlPane],
  host: {
    class: 'angular-flow__pane',
    '[class.draggable]': 'pane.draggable()',
    '[class.dragging]': 'pane.dragging()',
    // The box is inline, as upstream's `containerStyle`: the stylesheet has no rule for it.
    style: 'position: absolute; width: 100%; height: 100%; top: 0; left: 0',
  },
})
export class Pane {
  /** What a drag on the pane does. */
  protected readonly pane = inject(WlPane);
}
