import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Node } from '@wireloom/core';

/**
 * A regression page: nodes that are added already selected have to be selected like any other. Select the
 * first node, add two, then click the pane or another node.
 */
@Component({
  selector: 'app-nodes-node-selection-bug',
  imports: [Wireloom],
  template: `
    <div class="nodes selection-page">
      <button type="button" (click)="add()">Click me to add nodes that are already selected.</button>
      <div class="selection-flow">
        <wire-loom fitView [(nodes)]="nodes" />
      </div>
    </div>
  `,
  styles: `
    .selection-page {
      display: flex;
      flex-direction: column;
    }
    .selection-flow {
      flex: 1;
      min-height: 0;
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class NodeSelectionBug {
  protected readonly nodes = signal<Node[]>([
    { id: '0', position: { x: 0, y: 0 }, data: { label: 'Rectangle Select Me First' } },
  ]);
  private added = 0;

  protected add(): void {
    const node = (x: number, y: number): Node => {
      const id = String(++this.added);
      return { id, position: { x, y }, data: { label: `Button Node ${id}` }, selected: true };
    };
    const row = Math.floor(this.added / 2) + 1;
    const pair = [node(-100, 100 * row), node(100, 100 * row)];
    this.nodes.update((nodes) => [...nodes.map((old) => ({ ...old, selected: false })), ...pair]);
  }
}
