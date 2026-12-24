import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { flowA, flowB, type Graph } from './graphs';

/** Swapping the data of a flow is writing to the two signals it is bound to. */
@Component({
  selector: 'app-basics-switch',
  imports: [Panel, Wireloom],
  template: `
    <div class="basics">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeDragThreshold]="10">
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="show(flowA)">flow a</button>
          <button type="button" (click)="show(flowB)">flow b</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Switch {
  protected readonly flowA = flowA;
  protected readonly flowB = flowB;
  protected readonly nodes = signal<Node[]>(flowA.nodes);
  protected readonly edges = signal<Edge[]>(flowA.edges);

  protected show({ nodes, edges }: Graph): void {
    this.nodes.set(nodes);
    this.edges.set(edges);
  }
}
