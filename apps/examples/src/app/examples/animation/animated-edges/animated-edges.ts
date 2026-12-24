import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { AnimatedEdge } from '@wireloom/plugins/animation';

/** Edges with a marker that travels from the source to the target. */
@Component({
  selector: 'app-animated-edges',
  imports: [Wireloom],
  template: `
    <div class="animation-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" fitView />
    </div>
  `,
  styleUrl: '../animation.css',
  encapsulation: ViewEncapsulation.None,
})
export default class AnimatedEdges {
  protected readonly edgeTypes = { animated: AnimatedEdge };
  protected readonly nodes = signal<Node[]>([
    { id: 'orders', position: { x: 0, y: 0 }, data: { label: 'Orders' } },
    { id: 'stock', position: { x: -220, y: 200 }, data: { label: 'Stock' } },
    { id: 'billing', position: { x: 0, y: 200 }, data: { label: 'Billing' } },
    { id: 'mail', position: { x: 220, y: 200 }, data: { label: 'Mail' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'stock', source: 'orders', target: 'stock', type: 'animated' },
    { id: 'billing', source: 'orders', target: 'billing', type: 'animated', data: { shape: 'straight' } },
    {
      id: 'mail',
      source: 'orders',
      target: 'mail',
      type: 'animated',
      label: 'slow',
      data: { shape: 'smoothstep', duration: 5000, radius: 6 },
    },
  ]);
}
