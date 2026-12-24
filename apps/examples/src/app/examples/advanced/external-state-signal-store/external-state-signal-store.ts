import { Component, ViewEncapsulation, inject } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { FlowStore } from './flow-store';

/**
 * The state of the flow lives in a store, as with Redux in React Flow: the flow reads it through `[nodes]` and
 * `[edges]` and hands every change back through `(nodesChange)` and `(edgesChange)`. The store is a stand-in
 * for an NgRx SignalStore.
 */
@Component({
  selector: 'app-advanced-external-state-signal-store',
  imports: [Panel, Wireloom],
  providers: [FlowStore],
  template: `
    <div class="advanced">
      <wire-loom
        fitView
        attributionPosition="top-right"
        [nodes]="store.nodes()"
        [edges]="store.edges()"
        (nodesChange)="store.setNodes($event)"
        (edgesChange)="store.setEdges($event)"
        (selectionChange)="select($event)"
      >
        <wl-panel position="top-left"
          ><output class="readout">{{ store.summary() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ExternalStateSignalStore {
  protected readonly store = inject(FlowStore);

  protected select({ nodes, edges }: { nodes: Node[]; edges: Edge[] }): void {
    this.store.select([...nodes, ...edges].map(({ id }) => id));
  }
}
