import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';

const ids = Array.from({ length: 100 }, (_, index) => index);

/**
 * A hundred writes, one for each element. Nothing batches them implicitly, so each button puts its loop into
 * `transact()`: the application gets the new arrays once, and undo would take the loop back as one step.
 */
@Component({
  selector: 'app-composition-multi-set-nodes',
  imports: [Background, Controls, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="composition">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges">
        <wl-controls />
        <wl-background />
        <wl-panel position="top-left" class="buttons">
          <button type="button" (click)="setEach()">set nodes</button>
          <button type="button" (click)="updateEach()">update nodes</button>
          <button type="button" (click)="labelEach()">update edges</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class MultiSetNodes {
  private readonly flow = injectFlow();

  protected readonly nodes = signal<Node[]>(
    ids.map((index) => ({
      id: String(index),
      data: { label: `node ${String(index + 1)}` },
      position: { x: (index % 10) * 60, y: Math.floor(index / 10) * 60 },
      style: { width: 50, fontSize: '8px' },
    })),
  );
  protected readonly edges = signal<Edge[]>(
    ids.slice(1).map((index) => ({
      id: `${String(index - 1)}-${String(index)}`,
      source: String(index - 1),
      target: String(index),
    })),
  );

  protected setEach(): void {
    this.flow.transact(() => {
      for (const { id } of this.flow.getNodes()) {
        this.flow.setNodes((nodes) =>
          nodes.map((node) => (node.id === id ? { ...node, data: { label: 'node set' } } : node)),
        );
      }
    });
  }

  protected updateEach(): void {
    this.flow.transact(() => {
      for (const { id } of this.flow.getNodes()) this.flow.updateNodeData(id, { label: 'node update' });
    });
  }

  protected labelEach(): void {
    this.flow.transact(() => {
      for (const { id } of this.flow.getEdges()) this.flow.updateEdge(id, { label: 'edge update' });
    });
  }
}
