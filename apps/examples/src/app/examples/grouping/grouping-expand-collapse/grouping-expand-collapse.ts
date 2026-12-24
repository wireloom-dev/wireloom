import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlClipboard } from '@wireloom/plugins/clipboard';
import { WlGrouping } from '@wireloom/plugins/grouping';
import { WlHistory } from '@wireloom/plugins/history';
import { AreaNode } from './area-node';
import { GroupingTools } from './grouping-tools';
import { StepNode } from './step-node';

const across = { sourcePosition: 'right', targetPosition: 'left' } as const;

/**
 * Groups, and collapsing them. Drag a node into the area or out of it, close the area with its button, or close a step
 * to hide everything that follows it. Undo takes each of it back.
 */
@Component({
  selector: 'app-grouping-expand-collapse',
  imports: [Background, GroupingTools, Panel, WlClipboard, WlGrouping, WlHistory, Wireloom],
  template: `
    <wire-loom
      wlGrouping
      groupType="area"
      groupPadding="40"
      [collapsedSize]="{ width: 160, height: 50 }"
      wlHistory
      wlClipboard
      fitView
      [fitViewOptions]="{ maxZoom: 1 }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left">
        <app-grouping-tools />
        <button type="button" (click)="save()">save</button>
        <button type="button" [disabled]="!saved()" (click)="load()">load</button>
      </wl-panel>
    </wire-loom>
  `,
  styleUrl: './grouping-expand-collapse.css',
  encapsulation: ViewEncapsulation.None,
})
export default class GroupingExpandCollapse {
  protected readonly nodeTypes: NodeTypes = { area: AreaNode, step: StepNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'order', type: 'step', position: { x: 0, y: 120 }, data: { label: 'Order' } },
    {
      id: 'payment',
      type: 'area',
      position: { x: 220, y: 40 },
      width: 420,
      height: 220,
      data: { label: 'Payment' },
      ...across,
    },
    { id: 'check', type: 'step', parentId: 'payment', position: { x: 30, y: 80 }, data: { label: 'Check' } },
    { id: 'charge', type: 'step', parentId: 'payment', position: { x: 240, y: 50 }, data: { label: 'Charge' } },
    { id: 'refuse', type: 'step', parentId: 'payment', position: { x: 240, y: 140 }, data: { label: 'Refuse' } },
    { id: 'ship', type: 'step', position: { x: 720, y: 60 }, data: { label: 'Ship' } },
    { id: 'track', type: 'step', position: { x: 920, y: 20 }, data: { label: 'Track' } },
    { id: 'rate', type: 'step', position: { x: 920, y: 120 }, data: { label: 'Rate' } },
    { id: 'note', type: 'step', position: { x: 0, y: 320 }, data: { label: 'Note' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'order-check', source: 'order', target: 'check' },
    { id: 'check-charge', source: 'check', target: 'charge' },
    { id: 'check-refuse', source: 'check', target: 'refuse' },
    { id: 'charge-ship', source: 'charge', target: 'ship' },
    { id: 'ship-track', source: 'ship', target: 'track' },
    { id: 'ship-rate', source: 'ship', target: 'rate' },
  ]);
  /** The diagram as a file would have it: what is collapsed is a part of it. */
  protected readonly saved = signal('');

  protected save(): void {
    this.saved.set(JSON.stringify({ nodes: this.nodes(), edges: this.edges() }));
  }

  protected load(): void {
    const { nodes, edges } = JSON.parse(this.saved()) as { nodes: Node[]; edges: Edge[] };
    this.nodes.set(nodes);
    this.edges.set(edges);
  }
}
