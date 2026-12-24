import { Component, input, signal } from '@angular/core';
import { Wireloom, MarkerType, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';

/** One flow with its own nodes and edges. Its `name` is the id of the flow on the page. */
@Component({
  selector: 'app-example-flow',
  imports: [Background, MiniMap, Wireloom],
  template: `
    <wire-loom [id]="name()" [(nodes)]="nodes" [(edges)]="edges">
      <wl-background />
      <wl-minimap [ariaLabel]="'Minimap of ' + name()" />
    </wire-loom>
  `,
})
export class ExampleFlow {
  readonly name = input.required<string>();

  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 }, className: 'light' },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 }, className: 'light' },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 }, className: 'light' },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 }, className: 'light' },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', animated: true, markerEnd: { type: MarkerType.Arrow } },
    { id: 'e1-3', source: '1', target: '3' },
  ]);
}
