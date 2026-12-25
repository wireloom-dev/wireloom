import { Component, ViewEncapsulation, inject } from '@angular/core';
import { FlowAnnouncer, FlowOptions, WlNodesSelection } from '@wireloom/primitives';

/** The box around the selected nodes, with the classes of upstream. The shell renders it while it is active. */
@Component({
  selector: 'div[wlKitNodesSelection]',
  imports: [WlNodesSelection],
  template: `<div
    wlNodesSelection
    role="group"
    [attr.aria-label]="messages()['selection.ariaLabel']"
    class="angular-flow__nodesselection-rect"
  ></div>`,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__nodesselection angular-flow__container', '[class]': 'noPanClass()' },
})
export class NodesSelection {
  /** The texts of the flow. */
  protected readonly messages = inject(FlowAnnouncer).messages;
  /** The class of an area that does not move the viewport. */
  protected readonly noPanClass = inject(FlowOptions).get('noPanClass');
}
