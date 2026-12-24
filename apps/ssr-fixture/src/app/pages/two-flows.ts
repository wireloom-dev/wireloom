import { Component, signal } from '@angular/core';
import { Wireloom } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';
import { edges, frame, nodes } from '../graph';

/** Two flows of the same nodes and edges. Neither has an id, so the library has to tell them apart. */
@Component({
  selector: 'app-two-flows',
  imports: [Background, MiniMap, Wireloom],
  template: `
    @for (flow of flows; track $index) {
      <div class="frame">
        <wire-loom [(nodes)]="flow.nodes" [(edges)]="flow.edges" [width]="frame.width" [height]="frame.height" fitView>
          <wl-background />
          <wl-minimap />
        </wire-loom>
      </div>
    }
  `,
})
export class TwoFlows {
  protected readonly frame = frame;
  protected readonly flows = [1, 2].map(() => ({ nodes: signal(nodes()), edges: signal(edges()) }));
}
