import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';

/** The type of a node is a field like any other: write a new node object, and it is drawn as that type. */
@Component({
  selector: 'app-nodes-node-type-change',
  imports: [Panel, Wireloom],
  template: `
    <div class="nodes">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges">
        <wl-panel position="top-right"><button type="button" (click)="change()">change type</button></wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class NodeTypeChange {
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Input' }, position: { x: 0, y: 80 }, sourcePosition: 'right' },
    {
      id: '2',
      type: 'output',
      data: { label: 'A Node' },
      position: { x: 250, y: 0 },
      sourcePosition: 'right',
      targetPosition: 'left',
    },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', type: 'smoothstep', animated: true },
  ]);

  protected change(): void {
    this.nodes.update((nodes) =>
      nodes.map((node) =>
        node.type === 'input' ? node : { ...node, type: node.type === 'default' ? 'output' : 'default' },
      ),
    );
  }
}
