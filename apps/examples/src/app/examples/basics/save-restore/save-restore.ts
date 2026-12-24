import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type FlowDocument, type Node } from '@wireloom/core';

const KEY = 'wireloom-example-flow';

/**
 * Saving and restoring a flow. `toObject()` gives the nodes, the edges and the viewport; restoring writes
 * the two signals of `[(nodes)]` and `[(edges)]` and calls `setViewport()`. The document is kept in
 * `localStorage`, where the React example uses the library `localforage`.
 */
@Component({
  selector: 'app-basics-save-restore',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="basics">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges">
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="save()">save</button>
          <button type="button" (click)="restore()">restore</button>
          <button type="button" (click)="add()">add node</button>
        </wl-panel>
        <wl-panel position="top-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class SaveRestore {
  private readonly flow = injectFlow();

  protected readonly message = signal('');
  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node 1' }, position: { x: 100, y: 100 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);

  protected save(): void {
    localStorage.setItem(KEY, JSON.stringify(this.flow.toObject()));
    this.message.set('Saved.');
  }

  protected restore(): void {
    const saved = localStorage.getItem(KEY);
    if (saved === null) {
      this.message.set('Nothing is saved yet.');
      return;
    }
    // Only this page writes the key. An application that lets others write it checks what it reads.
    const { nodes, edges, viewport } = JSON.parse(saved) as FlowDocument;
    this.nodes.set(nodes);
    this.edges.set(edges);
    void this.flow.setViewport(viewport);
    this.message.set('Restored.');
  }

  protected add(): void {
    this.nodes.update((nodes) => [
      ...nodes,
      {
        id: crypto.randomUUID(),
        data: { label: 'Added node' },
        position: { x: 250 + (nodes.length % 3) * 170, y: 60 + nodes.length * 40 },
      },
    ]);
  }
}
