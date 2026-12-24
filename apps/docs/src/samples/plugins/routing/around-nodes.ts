import { Component, signal } from '@angular/core';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { orthogonalRouter, withEdgeRouting } from '@wireloom/routing';

@Component({
  selector: 'app-routed-flow',
  imports: [Wireloom],
  providers: [provideWireloom(withEdgeRouting({ routed: orthogonalRouter() }))],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />`,
})
export class RoutedFlow {
  protected readonly nodes = signal<Node[]>([
    { id: 'order', position: { x: 0, y: 0 }, data: { label: 'Order' } },
    { id: 'check', position: { x: 20, y: 120 }, data: { label: 'Check' } },
    { id: 'ship', position: { x: 0, y: 240 }, data: { label: 'Ship' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'order-ship', source: 'order', target: 'ship', type: 'routed' }]);
}
