import { Component, ViewEncapsulation, signal } from '@angular/core';
import {
  Wireloom,
  Panel,
  injectFlow,
  injectUpdateNodeInternals,
  provideFlow,
  type Edge,
  type Node,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { DebugNode } from './debug-node';
import { initialEdges, initialNodes } from './subflow-graph';

/**
 * Nodes inside nodes: `parentId`, a parent as the `extent` of a child, `expandParent`, and `changeParent`.
 * A child is placed relative to its parent and drawn above it.
 */
@Component({
  selector: 'app-nodes-subflow',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="nodes debug-page">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" [nodeOrigin]="[0, 0]">
        <wl-minimap />
        <wl-controls />
        <wl-background />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="resetViewport()">reset transform</button>
          <button type="button" (click)="shuffle()">change pos</button>
          <button type="button" (click)="toggleClasses()">toggle classnames</button>
          <button type="button" (click)="toggleChildren()">toggle child nodes</button>
          <button type="button" (click)="showObject()">toObject</button>
          <button type="button" (click)="nodes.set(initialNodes)">set nodes</button>
          <button type="button" (click)="measure()">update node internals</button>
          <button type="button" (click)="adopt()">change parent</button>
        </wl-panel>
        <wl-panel position="top-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styles: `
    .debug-page .debug-info {
      font-size: 11px;
    }
    .debug-page .debug-id {
      position: absolute;
      top: 2px;
      left: 2px;
      color: #889;
      font-size: 10px;
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Subflow {
  private readonly flow = injectFlow();
  private readonly updateNodeInternals = injectUpdateNodeInternals();

  protected readonly nodeTypes = { default: DebugNode };
  protected readonly initialNodes = initialNodes;
  protected readonly nodes = signal<Node[]>(initialNodes);
  protected readonly edges = signal<Edge[]>(initialEdges);
  protected readonly message = signal('');

  protected resetViewport(): void {
    void this.flow.setViewport({ x: 0, y: 0, zoom: 1 });
  }

  protected shuffle(): void {
    this.nodes.update((nodes) =>
      nodes.map((node) =>
        node.parentId ? node : { ...node, position: { x: Math.random() * 400, y: Math.random() * 400 } },
      ),
    );
  }

  protected toggleClasses(): void {
    this.nodes.update((nodes) =>
      nodes.map((node) => ({ ...node, className: node.className === 'light' ? 'dark' : 'light' })),
    );
  }

  protected toggleChildren(): void {
    this.nodes.update((nodes) => nodes.map((node) => ({ ...node, hidden: !!node.parentId && !node.hidden })));
  }

  protected showObject(): void {
    const { nodes, edges } = this.flow.toObject();
    this.message.set(`${String(nodes.length)} nodes, ${String(edges.length)} edges`);
  }

  protected measure(): void {
    this.updateNodeInternals(this.nodes().map(({ id }) => id));
  }

  protected adopt(): void {
    this.flow.changeParent('4b1', '5');
  }
}
