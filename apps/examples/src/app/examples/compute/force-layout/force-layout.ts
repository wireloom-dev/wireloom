import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { injectCompute, type ForceGraph } from '@wireloom/compute';
import { Panel, Wireloom, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { injectAutoLayout } from '@wireloom/layout';
import { networkOf } from './network';

const start = networkOf(25);

/** Up to 5,000 nodes arranged by the force kernel in a worker, and how long the kernel took. */
@Component({
  selector: 'app-force-layout',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="compute-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [minZoom]="0.02" onlyRenderVisibleElements fitView>
        <wl-panel position="top-left" class="buttons">
          @for (count of counts; track count) {
            <button type="button" [disabled]="layout.running()" (click)="show(count)">{{ count }} nodes</button>
          }
          <button type="button" [disabled]="layout.running()" (click)="arrange()">arrange</button>
          <button type="button" [disabled]="!layout.running()" (click)="layout.cancel()">cancel</button>
          <output>{{ readout() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../compute.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ForceLayoutPage {
  private readonly flow = injectFlow();
  private readonly compute = injectCompute({
    worker: () => new Worker(new URL('../compute.worker', import.meta.url), { type: 'module' }),
  });
  private readonly took = signal<number | undefined>(undefined);

  protected readonly counts = [25, 1000, 5000];
  protected readonly nodes = signal<Node[]>(start.nodes);
  protected readonly edges = signal<Edge[]>(start.edges);
  protected readonly layout = injectAutoLayout({
    engine: { layout: (graph, taken) => this.measured(graph, taken) },
    duration: 0,
  });
  protected readonly readout = computed(() => {
    const took = this.took();
    if (took === undefined) return 'not arranged yet';
    return `arranged in ${took.toFixed(0)} ms with ${this.compute.backend() === 'wasm' ? 'WebAssembly' : 'JavaScript'}`;
  });

  protected show(count: number): void {
    const { nodes, edges } = networkOf(count);
    this.nodes.set(nodes);
    this.edges.set(edges);
    this.took.set(undefined);
  }

  protected async arrange(): Promise<void> {
    if (await this.layout.run()) await this.flow.fitView();
  }

  private async measured(graph: ForceGraph, taken: AbortSignal) {
    const from = performance.now();
    const result = await this.compute.forceLayout(graph, taken);
    this.took.set(performance.now() - from);
    return result;
  }
}
