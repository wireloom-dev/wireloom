import { Component, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow, type Node, type NodeDragEvent } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

const square = { x: 0, y: 0, width: 100, height: 100 };

/**
 * While a node is dragged, `getIntersectingNodes` finds the nodes under it, which are highlighted, and
 * `isNodeIntersecting` says whether it is over the square at the origin.
 */
@Component({
  selector: 'app-intersection',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      (nodeDrag)="highlight($event)"
      [minZoom]="0.2"
      [maxZoom]="4"
      [selectNodesOnDrag]="false"
      fitView
    >
      <wl-background />
      <wl-minimap />
      <wl-controls />
      <wl-panel position="top-right">
        <output>{{ overSquare() ? 'over the square' : 'not over the square' }}</output>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    wire-loom ::ng-deep .angular-flow__node.highlight {
      background-color: #c62828;
      color: white;
    }
  `,
})
export default class Intersection {
  private readonly flow = injectFlow();

  protected readonly overSquare = signal(false);
  protected readonly nodes = signal<Node[]>([
    {
      id: '0',
      data: { label: 'square' },
      position: { x: 0, y: 0 },
      width: 100,
      height: 100,
      draggable: false,
      style: { opacity: 0.5 },
    },
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 0, y: 150 }, width: 200, height: 100 },
    { id: '2', data: { label: 'Node 2' }, position: { x: 0, y: 300 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 250, y: 0 } },
    { id: '4', data: { label: 'Node' }, position: { x: 350, y: 150 }, style: { width: '50px', height: '50px' } },
  ]);

  protected highlight({ node }: NodeDragEvent): void {
    const under = new Set(this.flow.getIntersectingNodes(node).map(({ id }) => id));
    this.overSquare.set(this.flow.isNodeIntersecting(node, square));
    this.flow.transact(() => {
      for (const { id } of this.flow.getNodes()) this.flow.updateNode(id, { class: under.has(id) ? 'highlight' : '' });
    });
  }
}
