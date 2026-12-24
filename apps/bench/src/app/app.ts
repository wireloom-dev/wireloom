import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { createPage, selectAll, updateOne } from '../shared/page';
import { options } from './app.config';
import { BenchNode } from './node';

const { documents, viewport } = createPage(options);

/** The page of `react/main.tsx`, written with the library: two arrays in the component, bound both ways. */
@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: `
    <div class="bench-toolbar">
      <button type="button" data-action="mount" (click)="mounted.set(!mounted())">Mount</button>
      <button type="button" data-action="replace" (click)="replace()">Replace</button>
      <button type="button" data-action="update" (click)="update()">Update</button>
      <button type="button" data-action="select" (click)="select()">Select</button>
    </div>
    <div class="bench-pane">
      @if (mounted()) {
        <wire-loom
          [(nodes)]="nodes"
          [(edges)]="edges"
          [nodeTypes]="nodeTypes"
          [defaultViewport]="viewport"
          minZoom="0.01"
        />
      }
    </div>
  `,
})
export class App {
  protected readonly nodeTypes = { bench: BenchNode };
  protected readonly viewport = viewport;
  protected readonly mounted = signal(false);
  protected readonly nodes = signal<Node[]>(documents[0].nodes);
  protected readonly edges = signal<Edge[]>(documents[0].edges);
  private shown: 0 | 1 = 0;
  private step = 0;
  private selected = false;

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
}
