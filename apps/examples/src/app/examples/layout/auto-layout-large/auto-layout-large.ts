import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow, type Edge, type Node, type NodeChangeset } from '@wireloom/core';
import { injectAutoLayout } from '@wireloom/layout';
import { elkEngine } from '@wireloom/layout/elk';
import ELK from 'elkjs/lib/elk-api';
import { FrameWatch } from './frame-watch';

/** A tree with some edges across, so that there are layers with crossings to sort out. */
function graphOf(count: number): { nodes: Node[]; edges: Edge[] } {
  const columns = Math.ceil(Math.sqrt(count));
  const nodes = Array.from({ length: count }, (_, index): Node => ({
    id: String(index),
    position: { x: (index % columns) * 120, y: Math.floor(index / columns) * 50 },
    width: 100,
    height: 30,
    data: { label: String(index) },
  }));
  const edges = nodes.flatMap(({ id: target }, index): Edge[] => {
    const across = index > 40 && index % 25 === 4;
    return [
      ...(index > 0 ? [{ id: `e${target}`, source: String(Math.floor((index - 1) / 3)), target }] : []),
      ...(across ? [{ id: `x${target}`, source: String(index - 37), target }] : []),
    ];
  });
  return { nodes, edges };
}

const start = graphOf(25);

/** Up to 5,000 nodes laid out by ELK in a worker, and how long the page did not answer meanwhile. */
@Component({
  selector: 'app-auto-layout-large',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="layout-page">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [minZoom]="0.02"
        onlyRenderVisibleElements
        (nodeChanges)="changed($event)"
      >
        <wl-panel position="top-left" class="buttons">
          @for (count of counts; track count) {
            <button type="button" [disabled]="layout.running()" (click)="show(count)">{{ count }} nodes</button>
          }
          <button type="button" [disabled]="layout.running()" (click)="arrange()">lay out</button>
          <button type="button" [disabled]="!layout.running()" (click)="layout.cancel()">cancel</button>
          <output>{{ readout() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../layout.css',
  encapsulation: ViewEncapsulation.None,
})
export default class AutoLayoutLarge {
  private readonly flow = injectFlow();
  private readonly watch = new FrameWatch();
  private readonly computing = signal<number | null>(null);
  private readonly moving = signal<number | null>(null);

  protected readonly counts = [25, 1000, 5000];
  protected readonly nodes = signal<Node[]>(start.nodes);
  protected readonly edges = signal<Edge[]>(start.edges);
  protected readonly layout = injectAutoLayout({
    engine: elkEngine({
      elk: () =>
        new ELK({ workerFactory: () => new Worker(new URL('../elk.worker', import.meta.url), { type: 'module' }) }),
    }),
  });
  protected readonly readout = computed(() => {
    const ms = (value: number | null) => (value === null ? '-' : `${value.toFixed(1)} ms`);
    return `longest frame while computing: ${ms(this.computing())}, while moving: ${ms(this.moving())}`;
  });

  protected show(count: number): void {
    const { nodes, edges } = graphOf(count);
    this.nodes.set(nodes);
    this.edges.set(edges);
  }

  protected async arrange(): Promise<void> {
    this.computing.set(null);
    this.moving.set(null);
    this.watch.start();
    const arrived = await this.layout.run();
    const longest = this.watch.stop();
    if (!arrived) return;
    this.moving.set(longest);
    await this.flow.fitView();
  }

  protected changed(changes: NodeChangeset): void {
    if (this.computing() !== null || !changes.toArray().some(({ type }) => type === 'position')) return;
    this.computing.set(this.watch.stop());
    this.watch.start();
  }
}
