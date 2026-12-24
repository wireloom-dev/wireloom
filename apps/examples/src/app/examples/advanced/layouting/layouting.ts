import { Component, ViewEncapsulation, signal } from '@angular/core';
import {
  Wireloom,
  MarkerType,
  Panel,
  injectFlow,
  provideFlow,
  type CoordinateExtent,
  type Edge,
  type Node,
} from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { initialEdges, initialNodes } from './graph';
import { layout, type Direction } from './layered-layout';

/**
 * An automatic layout applied to a flow: positions and handle sides are computed from the graph and written
 * with `setNodes`. The layout is a small layered one that stands in for dagre.
 */
@Component({
  selector: 'app-advanced-layouting',
  imports: [Controls, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="advanced">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeExtent]="extent" (init)="arrange('TB')">
        <wl-controls />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="arrange('TB')">vertical layout</button>
          <button type="button" (click)="arrange('LR')">horizontal layout</button>
          <button type="button" (click)="unselect()">unselect nodes</button>
          <button type="button" (click)="changeMarker()">change marker</button>
          <button type="button" (click)="fit()">fitView</button>
          <button type="button" (click)="fitPartially()">fitView partially</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Layouting {
  private readonly flow = injectFlow();

  protected readonly extent: CoordinateExtent = [
    [0, 0],
    [1000, 1000],
  ];
  protected readonly nodes = signal<Node[]>(initialNodes);
  protected readonly edges = signal<Edge[]>(initialEdges);

  protected arrange(direction: Direction): void {
    const positions = layout(this.flow.getNodes(), this.flow.getEdges(), direction);
    const horizontal = direction === 'LR';
    this.flow.setNodes((nodes) =>
      nodes.map((node) => ({
        ...node,
        position: positions.get(node.id) ?? node.position,
        sourcePosition: horizontal ? 'right' : 'bottom',
        targetPosition: horizontal ? 'left' : 'top',
      })),
    );
  }

  protected unselect(): void {
    this.flow.setNodes((nodes) => nodes.map((node) => ({ ...node, selected: false })));
  }

  protected changeMarker(): void {
    this.flow.setEdges((edges) =>
      edges.map((edge) => {
        const open = typeof edge.markerEnd === 'object' && edge.markerEnd.type === MarkerType.Arrow;
        return { ...edge, markerEnd: { type: open ? MarkerType.ArrowClosed : MarkerType.Arrow } };
      }),
    );
  }

  protected fit(): void {
    void this.flow.fitView();
  }

  protected fitPartially(): void {
    void this.flow.fitView({ nodes: this.flow.getNodes().slice(0, 2) });
  }
}
