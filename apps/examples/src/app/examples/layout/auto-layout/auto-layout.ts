import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { injectAutoLayout, workerEngine, type LayoutDirection, type LayoutEngine } from '@wireloom/layout';
import { forceEngine } from '@wireloom/layout/d3-force';
import { treeEngine } from '@wireloom/layout/d3-hierarchy';
import { dagreEngine } from '@wireloom/layout/dagre';
import { elkEngine } from '@wireloom/layout/elk';
import ELK from 'elkjs/lib/elk-api';
import { edges, nodes } from './graph';

/** The graph of the Layouting example, laid out by the engine of your choice. Every engine is used the same way. */
@Component({
  selector: 'app-auto-layout',
  imports: [Controls, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="layout-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView>
        <wl-controls />
        <wl-panel position="top-left" class="buttons">
          @for (name of names; track name) {
            <button type="button" [attr.aria-pressed]="engine() === name" (click)="use(name)">{{ name }}</button>
          }
          <button type="button" (click)="turn()">turn to {{ direction() === 'TB' ? 'LR' : 'TB' }}</button>
          <output>{{ layout.running() ? 'running' : 'done' }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../layout.css',
  encapsulation: ViewEncapsulation.None,
})
export default class AutoLayoutPage {
  private readonly engines = {
    dagre: dagreEngine(),
    'dagre in a worker': workerEngine(
      () => new Worker(new URL('../layout.worker', import.meta.url), { type: 'module' }),
    ),
    'ELK in a worker': elkEngine({
      elk: () =>
        new ELK({ workerFactory: () => new Worker(new URL('../elk.worker', import.meta.url), { type: 'module' }) }),
    }),
    tree: treeEngine(),
    force: forceEngine(),
  } satisfies Record<string, LayoutEngine>;
  private readonly flow = injectFlow();

  protected readonly names = Object.keys(this.engines) as (keyof typeof this.engines)[];
  protected readonly engine = signal<keyof typeof this.engines>('dagre');
  protected readonly direction = signal<LayoutDirection>('TB');
  protected readonly nodes = signal<Node[]>(nodes);
  protected readonly edges = signal<Edge[]>(edges);
  protected readonly layout = injectAutoLayout(() => ({
    engine: this.engines[this.engine()],
    direction: this.direction(),
    turnHandles: true,
  }));

  protected use(name: keyof typeof this.engines): void {
    this.engine.set(name);
    void this.arrange();
  }

  protected turn(): void {
    this.direction.update((direction) => (direction === 'TB' ? 'LR' : 'TB'));
    void this.arrange();
  }

  private async arrange(): Promise<void> {
    if (await this.layout.run()) await this.flow.fitView({ duration: 200 });
  }
}
