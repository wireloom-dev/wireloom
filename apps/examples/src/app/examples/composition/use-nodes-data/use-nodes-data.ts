import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { ResultNode, TextNode, UppercaseNode, type TextGraphNode } from './data-nodes';

/**
 * The hook `useNodesData()` is `injectNodesData()`: the data of other nodes, which does not notify when they
 * move or are selected. Type into a text node and follow it through the graph.
 */
@Component({
  selector: 'app-composition-use-nodes-data',
  imports: [Background, Controls, Wireloom],
  template: `
    <div class="composition data-page">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes">
        <wl-controls />
        <wl-background />
      </wire-loom>
    </div>
  `,
  styles: `
    .data-page .card {
      display: block;
    }
    .data-page input {
      width: 100px;
    }
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseNodesData {
  protected readonly nodeTypes = { text: TextNode, uppercase: UppercaseNode, result: ResultNode };

  protected readonly nodes = signal<TextGraphNode[]>([
    { id: '1', type: 'text', data: { text: 'hello' }, position: { x: -100, y: -50 } },
    { id: '1a', type: 'uppercase', data: { text: '' }, position: { x: 100, y: 0 } },
    { id: '1b', type: 'uppercase', data: { text: '' }, position: { x: 100, y: -100 } },
    { id: '2', type: 'text', data: { text: 'world' }, position: { x: 0, y: 100 } },
    { id: '3a', type: 'result', data: {}, position: { x: 300, y: -75 } },
    { id: '3b', type: 'result', data: {}, position: { x: 300, y: 50 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-1a', source: '1', target: '1a' },
    { id: 'e1b-3a', source: '1b', target: '3a' },
    { id: 'e1-1b', source: '1', target: '1b' },
    { id: 'e1a-3b', source: '1a', target: '3b' },
    { id: 'e2-3b', source: '2', target: '3b' },
  ]);
}
