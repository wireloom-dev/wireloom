import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Wireloom, Panel, injectFlowEvent, provideFlow, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { NodeA, NodeB } from './lettered-nodes';

/**
 * `[nodeTypes]` may change while the flow runs. A node whose type is not in the object is drawn as the
 * default node, and the flow reports it. `injectFlowEvent` hears the report, which then stays off the console.
 */
@Component({
  selector: 'app-nodes-node-types-object-change',
  providers: [provideFlow()],
  imports: [Panel, Wireloom],
  template: `
    <div class="nodes lettered-page">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes()">
        <wl-panel position="top-right"><button type="button" (click)="change()">change type</button></wl-panel>
        <wl-panel position="top-left"
          ><output class="readout">{{ problem() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styles: `
    .lettered-page .lettered {
      padding: 10px 15px;
      border: 1px solid #ddd;
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class NodeTypesObjectChange {
  private readonly set = signal<'a' | 'b'>('a');
  protected readonly nodeTypes = computed((): NodeTypes => (this.set() === 'a' ? { a: NodeA } : { b: NodeB }));
  protected readonly problem = signal('');

  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Input' }, position: { x: 0, y: 80 }, sourcePosition: 'right' },
    { id: '2', type: 'a', data: { label: 'A Node' }, position: { x: 250, y: 0 } },
    { id: '3', type: 'b', data: { label: 'B Node' }, position: { x: 450, y: 0 } },
  ]);
  protected readonly edges = signal<Edge[]>([]);

  constructor() {
    injectFlowEvent('flowError', ({ message }) => {
      this.problem.set(message);
    });
  }

  protected change(): void {
    this.set.update((set) => (set === 'a' ? 'b' : 'a'));
  }
}
