import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';

@Component({
  selector: 'app-large-flow',
  imports: [Wireloom],
  providers: [provideWebglEdgeLayer()],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />`,
})
export class LargeFlow {
  protected readonly nodes = signal<Node[]>(
    Array.from({ length: 400 }, (_, index) => ({
      id: String(index),
      position: { x: (index % 20) * 200, y: Math.floor(index / 20) * 130 },
      data: { label: String(index) },
    })),
  );
  protected readonly edges = signal<Edge[]>(
    Array.from({ length: 400 * 50 }, (_, index) => ({
      id: String(index),
      source: String(index % 400),
      target: String((index * 7 + 1) % 400),
    })),
  );
}
