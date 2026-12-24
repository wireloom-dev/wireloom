import { Component } from '@angular/core';
import { ViewportPortal, injectInternalNodes } from '@wireloom/core';

/** What the flow knows about each node, written under it, in flow coordinates. */
@Component({
  selector: 'app-node-inspector',
  imports: [ViewportPortal],
  template: `
    <wl-viewport-portal>
      @for (node of nodes(); track node.id) {
        <div
          class="info"
          [style.transform]="
            'translate(' +
            node.internals.positionAbsolute.x +
            'px, ' +
            (node.internals.positionAbsolute.y + (node.measured.height ?? 0)) +
            'px)'
          "
        >
          <div>id: {{ node.id }}</div>
          <div>type: {{ node.type ?? 'default' }}</div>
          <div>
            position: {{ node.internals.positionAbsolute.x.toFixed(1) }},
            {{ node.internals.positionAbsolute.y.toFixed(1) }}
          </div>
          <div>dimensions: {{ node.measured.width }} × {{ node.measured.height }}</div>
        </div>
      }
    </wl-viewport-portal>
  `,
})
export class NodeInspector {
  protected readonly nodes = injectInternalNodes();
}
