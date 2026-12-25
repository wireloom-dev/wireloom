import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type EdgeChangeset, type Node } from '@wireloom/core';
import { orthogonalRouter, withEdgeRouting } from '@wireloom/routing';
import { workerRouter } from '@wireloom/routing/worker';
import { graphOf } from './graph';

const start = graphOf(25, 'page');

/** Up to 5,000 nodes with routed edges, and how many of them a change concerns. The router runs in a worker or not. */
@Component({
  selector: 'app-routed-edges-large',
  imports: [Panel, Wireloom],
  providers: [
    provideWireloom(
      withEdgeRouting({
        page: orthogonalRouter(),
        worker: workerRouter(() => new Worker(new URL('../routing.worker', import.meta.url), { type: 'module' })),
      }),
    ),
  ],
  template: `
    <div class="routing-page">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [minZoom]="0.02"
        onlyRenderVisibleElements
        (edgeChanges)="note($event)"
      >
        <wl-panel position="top-left" class="buttons">
          @for (count of counts; track count) {
            <button type="button" (click)="show(count, 'page')">{{ count }} nodes</button>
            <button type="button" (click)="show(count, 'worker')">{{ count }} nodes, in a worker</button>
          }
          <output>{{ readout() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../routing.css',
  encapsulation: ViewEncapsulation.None,
})
export default class RoutedEdgesLarge {
  private readonly changed = signal(0);

  protected readonly counts = [25, 1000, 5000];
  protected readonly nodes = signal<Node[]>(start.nodes);
  protected readonly edges = signal<Edge[]>(start.edges);
  protected readonly readout = computed(
    () => `The last change led ${String(this.changed())} of ${String(this.edges().length)} edges another way.`,
  );

  protected show(count: number, type: string): void {
    const { nodes, edges } = graphOf(count, type);
    this.nodes.set(nodes);
    this.edges.set(edges);
  }

  protected note(changes: EdgeChangeset): void {
    this.changed.set(changes.toArray().filter(({ type }) => type === 'update').length);
  }
}
