import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, injectFlowEvent, provideFlow, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

const a: Node = { id: 'a', data: { label: 'A' }, position: { x: 250, y: 5 } };
const b: Node = { id: 'b', data: { label: 'B' }, position: { x: 100, y: 100 } };
const c: Node = { id: 'c', data: { label: 'C' }, position: { x: 400, y: 100 } };

/**
 * React queues the updates of one event and applies them together. Here nothing is queued: each call writes at
 * once and the next line reads the result. Calls that belong together say so with `transact()`: they are one
 * transaction, seen once by the application and by the history. The panel counts the transactions.
 */
@Component({
  selector: 'app-composition-set-nodes-batching',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="composition">
      <wire-loom fitView [defaultNodes]="[]" [defaultEdges]="[]" [minZoom]="0.2" [maxZoom]="4">
        <wl-background variant="dots" />
        <wl-minimap />
        <wl-controls />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="apart()">queue multiple setNodes calls</button>
          <button type="button" (click)="together()">the same calls in transact</button>
        </wl-panel>
        <wl-panel position="top-left"
          ><output class="readout">{{ transactions() }} transactions</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class SetNodesBatching {
  private readonly flow = injectFlow();

  protected readonly transactions = signal(0);

  constructor() {
    injectFlowEvent('transaction', ({ meta, nodeChanges }) => {
      // Only what the buttons write: not the sizes the browser finds out.
      if (meta.origin === 'api' && nodeChanges.some(({ type }) => type !== 'dimensions')) {
        this.transactions.update((count) => count + 1);
      }
    });
  }

  protected apart(): void {
    this.flow.setNodes([a]);
    this.flow.setNodes((nodes) => [...nodes, b]);
    this.flow.setNodes((nodes) => [...nodes, c]);
    this.flow.updateNode('a', ({ position }) => ({ position: { x: position.x + 20, y: position.y + 20 } }));
  }

  protected together(): void {
    this.flow.transact(() => {
      this.apart();
    });
  }
}
