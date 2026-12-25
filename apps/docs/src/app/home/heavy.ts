// A tangle of threads, for the two packages that carry a large graph: the edges are drawn with WebGL, and the
// places of the nodes are calculated in WebAssembly, in a worker.
import { Component, computed, signal } from '@angular/core';
import { injectCompute, type ForceGraph } from '@wireloom/compute';
import { Handle, Panel, Wireloom, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { injectAutoLayout } from '@wireloom/layout';
import { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';

const NODES = 1000;
const THREADS = 5000;
const DYES = ['#ffb84d', '#ff6b4f', '#35cfc9', '#ff8db1', '#a58bff'];
const SIZE = 14;
const SPREAD = 3200;

/** The same numbers every time. */
function dice(seed: number): () => number {
  return () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
}

function tangle(): { nodes: Node[]; edges: Edge[] } {
  const random = dice(7);
  const groups = 20;
  const dyeOf = (index: number): string => DYES[(index % groups) % DYES.length] ?? '';
  const middle = { position: 'top' as const, x: SIZE / 2, y: SIZE / 2, width: 0, height: 0 };
  const nodes = Array.from(
    { length: NODES },
    (_, index): Node => ({
      id: String(index),
      type: 'dot',
      position: { x: random() * SPREAD, y: random() * SPREAD * 0.5 },
      width: SIZE,
      height: SIZE,
      style: { '--dye': dyeOf(index) },
      // One handle serves both ends of a thread, in the loose connection mode.
      handles: [{ type: 'source', ...middle }],
      data: {},
    }),
  );
  // Most threads stay in their group, so there is something to find when they are untangled.
  const edges = Array.from({ length: THREADS }, (_, index): Edge => {
    const source = Math.floor(random() * NODES);
    const near = random() < 0.985;
    const step = Math.floor(random() * (NODES / groups)) * groups;
    const target = near ? (source + step) % NODES : Math.floor(random() * NODES);
    return {
      id: `t${String(index)}`,
      source: String(source),
      target: String(target),
      type: 'straight',
      style: { stroke: dyeOf(source), strokeWidth: 1.4, opacity: 0.55 },
    };
  }).filter(({ source, target }) => source !== target);
  return { nodes, edges };
}

@Component({
  selector: 'app-dot',
  imports: [Handle],
  template: `<wl-handle type="source" position="top" [connectable]="false" />`,
})
export class Dot {}

@Component({
  selector: 'app-heavy',
  imports: [Controls, Panel, Wireloom],
  providers: [provideFlow(), provideWebglEdgeLayer()],
  template: `
    <div class="heavy-flow">
      <wire-loom
        id="heavy"
        fitView
        connectionMode="loose"
        [minZoom]="0.03"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [nodesFocusable]="false"
        [edgesFocusable]="false"
        [nodesConnectable]="false"
        [zoomOnScroll]="false"
        [preventScrolling]="false"
      >
        <wl-controls [showInteractive]="false" />
        <wl-panel position="top-left">
          <button type="button" class="action" [disabled]="layout.running()" (click)="untangle()">
            {{ layout.running() ? 'Untangling' : 'Untangle' }}
          </button>
          <button type="button" class="quiet" [disabled]="layout.running()" (click)="mix()">Tangle again</button>
        </wl-panel>
      </wire-loom>
    </div>
    <p class="net-count" aria-live="polite">{{ readout() }}</p>
  `,
})
export class Heavy {
  private readonly flow = injectFlow();
  private readonly compute = injectCompute({
    worker: () => new Worker(new URL('./heavy.worker', import.meta.url), { type: 'module' }),
  });
  private readonly start = tangle();
  private readonly took = signal<number | undefined>(undefined);

  protected readonly nodeTypes = { dot: Dot };
  protected readonly nodes = signal(this.start.nodes);
  protected readonly edges = signal(this.start.edges);
  protected readonly layout = injectAutoLayout({
    engine: { layout: (graph, taken) => this.measured(graph, taken) },
    duration: 700,
  });
  protected readonly readout = computed(() => {
    const size = `${this.nodes().length.toLocaleString('en')} nodes, ${this.edges().length.toLocaleString('en')} threads.`;
    const took = this.took();
    if (took === undefined) return `${size} Untangle them.`;
    const how = this.compute.backend() === 'wasm' ? 'WebAssembly' : 'JavaScript, as this browser has no WebAssembly';
    return `${size} Arranged on your computer in ${took.toFixed(0)} ms, with ${how}.`;
  });

  protected async untangle(): Promise<void> {
    if (await this.layout.run()) await this.flow.fitView({ duration: 300 });
  }

  protected mix(): void {
    this.nodes.set(this.start.nodes);
    this.took.set(undefined);
    void this.flow.fitView();
  }

  private async measured(graph: ForceGraph, taken: AbortSignal) {
    const from = performance.now();
    const result = await this.compute.forceLayout(graph, taken);
    this.took.set(performance.now() - from);
    return result;
  }
}
