import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { GrowingNode } from './growing-node';

/**
 * The hook `useUpdateNodeInternals()` is `injectUpdateNodeInternals()`: it asks the flow to measure a node
 * again after a change it may not see by itself. Click the pane to add a node to connect to.
 */
@Component({
  selector: 'app-composition-use-update-node-internals',
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="composition growing-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" (paneClick)="addAt($event)" />
    </div>
  `,
  styles: `
    .growing-page .card {
      display: block;
      border: 1px solid #ddd;
    }
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseUpdateNodeInternals {
  private readonly flow = injectFlow();
  private added = 0;

  protected readonly nodeTypes = { growing: GrowingNode };
  protected readonly nodes = signal<Node[]>([{ id: '1', type: 'growing', data: {}, position: { x: 250, y: 5 } }]);
  protected readonly edges = signal<Edge[]>([]);

  protected addAt(event: MouseEvent): void {
    this.flow.addNodes({
      id: `added-${String(++this.added)}`,
      position: this.flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      data: { label: 'new node' },
      targetPosition: 'left',
      sourcePosition: 'right',
    });
  }
}
