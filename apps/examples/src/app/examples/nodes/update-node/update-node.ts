import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';

/**
 * Changing one node after it was created, with `updateNode` and `updateNodeData` of `injectFlow()`. Both
 * write a new object into `[(nodes)]`.
 */
@Component({
  selector: 'app-nodes-update-node',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="nodes">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [minZoom]="0.2" [maxZoom]="4">
        <wl-panel position="top-right" class="sheet">
          <label>label <input #label value="Node 1" (input)="rename(label.value)" /></label>
          <label>background <input #background value="#eee" (input)="paint(background.value)" /></label>
          <label>hidden <input #hidden type="checkbox" (change)="hide(hidden.checked)" /></label>
          <button type="button" (click)="move()">update position</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UpdateNode {
  private readonly flow = injectFlow();

  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node 1' }, position: { x: 100, y: 100 }, style: { backgroundColor: '#eee' } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);

  protected rename(label: string): void {
    this.flow.updateNodeData('1', { label });
  }

  protected paint(backgroundColor: string): void {
    this.flow.updateNode('1', { style: { backgroundColor } });
  }

  protected hide(hidden: boolean): void {
    this.flow.updateNode('1', { hidden });
    this.flow.updateEdge('e1-2', { hidden });
  }

  protected move(): void {
    this.flow.updateNode('1', ({ position }) => ({ position: { x: position.x + 10, y: position.y } }));
  }
}
