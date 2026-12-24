import { Component } from '@angular/core';
import { WlDragHandle, WlNoDrag, WlNoPan } from '@wireloom/core';

/** A button that can be pressed inside a node without dragging the node or panning the flow. */
@Component({
  selector: 'app-node-button',
  hostDirectives: [WlNoDrag, WlNoPan],
  template: '<ng-content />',
})
export class NodeButton {}

/** A bar a node is dragged by, and only by. */
@Component({
  selector: 'app-grip',
  hostDirectives: [WlDragHandle],
  template: 'drag here',
  host: { class: 'grip' },
})
export class Grip {}
