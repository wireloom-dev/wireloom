import { Component, signal } from '@angular/core';
import { MarkerType, Wireloom, type Edge, type Node } from '@wireloom/core';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';

@Component({
  selector: 'app-large-flow',
  imports: [Wireloom],
  providers: [provideCanvasEdgeLayer()],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />`,
})
export class LargeFlow {
  protected readonly nodes = signal<Node[]>([
    { id: 'order', position: { x: 0, y: 0 }, data: { label: 'Order' } },
    { id: 'invoice', position: { x: 80, y: 120 }, data: { label: 'Invoice' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'bill', source: 'order', target: 'invoice', label: 'bill', markerEnd: { type: MarkerType.ArrowClosed } },
  ]);
}
