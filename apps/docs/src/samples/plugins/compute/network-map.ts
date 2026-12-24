import { Component, signal } from '@angular/core';
import { injectCompute } from '@wireloom/compute';
import { Panel, Wireloom, provideFlow, type Edge, type Node } from '@wireloom/core';
import { injectAutoLayout } from '@wireloom/layout';

@Component({
  selector: 'app-network-map',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView>
      <wl-panel position="top-left">
        <button type="button" (click)="layout.run()">Arrange</button>
      </wl-panel>
    </wire-loom>
  `,
})
export class NetworkMap {
  private readonly compute = injectCompute({
    worker: () => new Worker(new URL('./compute.worker', import.meta.url), { type: 'module' }),
  });

  protected readonly layout = injectAutoLayout({
    engine: { layout: (graph, taken) => this.compute.forceLayout({ ...graph, repulsion: 1200 }, taken) },
  });
  protected readonly nodes = signal<Node[]>([
    { id: 'router', position: { x: 0, y: 0 }, data: { label: 'Router' } },
    { id: 'printer', position: { x: 0, y: 60 }, data: { label: 'Printer' } },
    { id: 'laptop', position: { x: 0, y: 120 }, data: { label: 'Laptop' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'router-printer', source: 'router', target: 'printer' },
    { id: 'router-laptop', source: 'router', target: 'laptop' },
  ]);
}
