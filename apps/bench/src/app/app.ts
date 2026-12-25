import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { createPage, journeyFrom, selectAll, updateOne } from '../shared/page';
import { Animation, type Targets } from './animation';
import { options } from './app.config';
import { BenchNode } from './node';

const { documents, viewport } = createPage(options);

/** The page of `react/main.tsx`, written with the library: two arrays in the component, bound both ways. */
@Component({
  selector: 'app-root',
  imports: [Animation, Wireloom],
  template: `
    <div class="bench-toolbar">
      <button type="button" data-action="mount" (click)="mounted.set(!mounted())">Mount</button>
      <button type="button" data-action="replace" (click)="replace()">Replace</button>
      <button type="button" data-action="update" (click)="update()">Update</button>
      <button type="button" data-action="select" (click)="select()">Select</button>
      <button type="button" data-action="animate" (click)="animate()">Animate</button>
    </div>
    <div class="bench-pane">
      @if (mounted()) {
        <wire-loom
          [(nodes)]="nodes"
          [(edges)]="edges"
          [nodeTypes]="nodeTypes"
          [defaultViewport]="viewport"
          [fitView]="fitted"
          [onlyRenderVisibleElements]="culled"
          minZoom="0.01"
        >
          @if (targets(); as targets) {
            <app-animation [targets]="targets" />
          }
        </wire-loom>
      }
    </div>
  `,
})
export class App {
  protected readonly nodeTypes = { bench: BenchNode };
  protected readonly viewport = viewport;
  protected readonly fitted = options.view === 'fitted';
  protected readonly culled = options.culled;
  protected readonly mounted = signal(false);
  protected readonly nodes = signal<Node[]>(documents[0].nodes);
  protected readonly edges = signal<Edge[]>(documents[0].edges);
  private shown: 0 | 1 = 0;
  private step = 0;
  private selected = false;
  /** Where the nodes go. Until then nothing of the animation is made. */
  protected readonly targets = signal<Targets | undefined>(undefined);
  private away = false;

  protected replace(): void {
    this.shown = this.shown === 0 ? 1 : 0;
    this.nodes.set(documents[this.shown].nodes);
    this.edges.set(documents[this.shown].edges);
  }

  protected update(): void {
    const step = this.step++;
    this.nodes.update((nodes) => updateOne(nodes, step));
  }

  protected select(): void {
    this.selected = !this.selected;
    this.nodes.update((nodes) => selectAll(nodes, this.selected));
    this.edges.update((edges) => selectAll(edges, this.selected));
  }

  protected animate(): void {
    this.targets.set(this.nodes().map(({ id, position }) => ({ id, position: journeyFrom(position, this.away) })));
    this.away = !this.away;
  }
}
