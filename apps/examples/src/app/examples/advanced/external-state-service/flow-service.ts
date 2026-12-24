import { Injectable, signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/core';

const node = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  data: { label: `Node ${id}` },
  position: { x, y },
  ...more,
});

/** The state of a flow as a plain service with signals: what a Pinia store is in Vue. */
@Injectable()
export class FlowService {
  readonly nodes = signal<Node[]>([
    node('1', 250, 5, { type: 'input' }),
    node('2', 100, 100),
    node('3', 400, 100),
    node('4', 400, 200),
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3' },
    { id: 'e3-4', source: '3', target: '4' },
  ]);

  shuffle(): void {
    this.nodes.update((nodes) =>
      nodes.map((each) => ({ ...each, position: { x: Math.random() * 400, y: Math.random() * 400 } })),
    );
  }

  toggleClass(): void {
    this.nodes.update((nodes) =>
      nodes.map((each) => ({ ...each, className: each.className === 'dark' ? 'light' : 'dark' })),
    );
  }

  reset(): void {
    this.edges.set([]);
    this.nodes.set([]);
  }
}
