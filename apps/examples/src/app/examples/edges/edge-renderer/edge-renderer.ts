import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { BoxEdge, InputEdge } from './input-edge';

/** Edge types as components, with labels that are ordinary HTML in the label layer above the edges. */
@Component({
  selector: 'app-edge-renderer',
  imports: [Background, Controls, MiniMap, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" snapToGrid fitView>
      <wl-minimap />
      <wl-controls />
      <wl-background />
    </wire-loom>
  `,
})
export default class EdgeRendererExample {
  protected readonly edgeTypes = { input: InputEdge, box: BoxEdge };
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Input 1' }, position: { x: 250, y: 0 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 150 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 450, y: 200 } },
    { id: '4', type: 'output', data: { label: 'Output 4' }, position: { x: 100, y: 450 } },
    { id: '5', type: 'output', data: { label: 'Output 5' }, position: { x: 450, y: 450 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', label: 'built-in label' },
    { id: 'e1-3', source: '1', target: '3', animated: true, style: { stroke: 'red' } },
    { id: 'e2-4', source: '2', target: '4', type: 'input', data: { text: 'custom edge' } },
    { id: 'e3-5', source: '3', target: '5', type: 'box', data: { text: 'custom edge 2' } },
  ]);
}
