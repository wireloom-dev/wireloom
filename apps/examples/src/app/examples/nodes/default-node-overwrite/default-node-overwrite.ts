import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlowEvent, provideFlow, WlNodeType, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';

/**
 * A template for the type `default` replaces the built-in node. A type nobody has registered is drawn as
 * `default` too, and the flow reports it. `injectFlowEvent` hears the report, which then stays off the console.
 */
@Component({
  selector: 'app-nodes-default-node-overwrite',
  providers: [provideFlow()],
  imports: [Background, Panel, Wireloom, WlNodeType],
  template: `
    <div class="nodes overwrite">
      <wire-loom fitView [defaultNodes]="initialNodes">
        <ng-template wlNodeType="default">
          <div class="overwritten">Custom node</div>
        </ng-template>
        <wl-background variant="lines" />
        <wl-panel position="top-left"
          ><output class="readout">{{ problem() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styles: `
    .overwrite .overwritten {
      padding: 10px;
      border: 1px solid #222;
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DefaultNodeOverwrite {
  protected readonly problem = signal('');
  protected readonly initialNodes: Node[] = [
    { id: '1', data: { label: 'Node 1' }, position: { x: 250, y: 5 }, className: 'light' },
    { id: '2', type: 'unregistered', data: { label: 'Node 2' }, position: { x: 100, y: 100 }, className: 'light' },
  ];

  constructor() {
    injectFlowEvent('flowError', ({ message }) => {
      this.problem.set(message);
    });
  }
}
