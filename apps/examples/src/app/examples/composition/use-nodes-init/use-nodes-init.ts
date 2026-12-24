import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, injectNodesInitialized, provideFlow, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';

/**
 * The hook `useNodesInitialized()` is `injectNodesInitialized()`: `true` once every node that is not hidden
 * has been measured. A new node makes it `false` until the node is measured.
 */
@Component({
  selector: 'app-composition-use-nodes-init',
  imports: [Background, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="composition">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [maxZoom]="unlimited">
        <wl-background />
        <wl-minimap />
        <wl-panel position="top-left" class="sheet">
          <button type="button" (click)="add()">add node</button>
          <output>nodes initialized: {{ initialized() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseNodesInit {
  private readonly flow = injectFlow();
  private added = 0;

  protected readonly initialized = injectNodesInitialized();
  protected readonly unlimited = Number.POSITIVE_INFINITY;
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 }, hidden: true },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ]);

  protected add(): void {
    this.flow.addNodes({
      id: `added-${String(++this.added)}`,
      data: { label: 'new node' },
      position: { x: Math.random() * 400, y: Math.random() * 400 },
    });
  }
}
