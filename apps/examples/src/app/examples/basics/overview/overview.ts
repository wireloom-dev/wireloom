import { Component, ViewEncapsulation, signal } from '@angular/core';
import {
  Wireloom,
  Handle,
  Panel,
  WlNodeType,
  type Edge,
  type Node,
  type OnBeforeDelete,
  type StyleDeclarations,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { NodeLabel, type NodeText } from './node-text';

type OverviewNode = Node<NodeText, 'input' | 'default' | 'output'>;

function node(id: string, x: number, y: number, data: NodeText, more: Partial<OverviewNode> = {}): OverviewNode {
  return { id, type: 'default', position: { x, y }, data, ...more };
}

/**
 * Most of what a flow does on one page: built-in node types drawn with templates, edge types and labels,
 * a minimap, controls, a background, a grid to snap to, a question before a deletion, and the outputs.
 * The last thing that happened is written at the top left.
 */
@Component({
  selector: 'app-basics-overview',
  imports: [Background, Controls, Handle, MiniMap, NodeLabel, Panel, Wireloom, WlNodeType],
  template: `
    <div class="basics">
      <wire-loom
        fitView
        snapToGrid
        connectionMode="strict"
        attributionPosition="top-right"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [snapGrid]="[25, 25]"
        [maxZoom]="Infinity"
        [fitViewOptions]="{ padding: 0.1 }"
        [connectionLineStyle]="connectionLineStyle"
        [beforeDelete]="confirmDelete"
        (init)="say('The flow is ready.')"
        (connect)="say('connected ' + $event.source + ' to ' + $event.target)"
        (delete)="say('deleted ' + $event.nodes.length + ' nodes and ' + $event.edges.length + ' edges')"
        (selectionChange)="say('selected ' + $event.nodes.length + ' nodes and ' + $event.edges.length + ' edges')"
        (paneClick)="say('pane click')"
        (paneScroll)="say('pane scroll')"
        (paneContextMenu)="say('pane context menu')"
        (nodeClick)="say('node click: ' + $event.node.id)"
        (nodeDoubleClick)="say('node double click: ' + $event.node.id)"
        (nodeDragStart)="say('drag start: ' + $event.node.id)"
        (nodeDragStop)="say('drag stop: ' + $event.node.id)"
        (selectionDragStart)="say('selection drag start')"
        (selectionDragStop)="say('selection drag stop')"
        (selectionContextMenu)="selectionMenu($event.event)"
        (edgeContextMenu)="say('edge context menu: ' + $event.edge.id)"
        (edgeDoubleClick)="say('edge double click: ' + $event.edge.id)"
        (edgeMouseEnter)="say('edge mouse enter: ' + $event.edge.id)"
        (edgeMouseLeave)="say('edge mouse leave: ' + $event.edge.id)"
        (moveStart)="say('move start')"
        (moveEnd)="say('move end at zoom ' + $event.viewport.zoom.toFixed(2))"
      >
        <ng-template wlNodeType="input" [wlNodeTypeOf]="nodes()" let-node>
          <app-node-text [text]="node.data" />
          <wl-handle type="source" position="bottom" />
        </ng-template>
        <ng-template wlNodeType="default" [wlNodeTypeOf]="nodes()" let-node>
          <wl-handle type="target" position="top" />
          <app-node-text [text]="node.data" />
          <wl-handle type="source" position="bottom" />
        </ng-template>
        <ng-template wlNodeType="output" [wlNodeTypeOf]="nodes()" let-node>
          <wl-handle type="target" position="top" />
          <app-node-text [text]="node.data" />
        </ng-template>

        <wl-background [gap]="25" />
        <wl-controls orientation="horizontal" />
        <wl-minimap [nodeBorderRadius]="2" [nodeColor]="nodeColor" [nodeStrokeColor]="nodeStrokeColor" />
        <wl-panel position="top-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Overview {
  protected readonly Infinity = Infinity;
  protected readonly message = signal('');
  protected readonly connectionLineStyle: StyleDeclarations = { stroke: '#ddd' };

  protected readonly nodes = signal<OverviewNode[]>([
    node('1', 250, 0, { label: 'Welcome to', strong: 'Wireloom!' }, { type: 'input' }),
    node('2', 100, 100, { label: 'This is a', strong: 'default node' }),
    node(
      '3',
      400,
      100,
      { label: 'This one has a', strong: 'custom style' },
      { style: { background: '#D6D5E6', color: '#333', border: '1px solid #222138', width: 180 } },
    ),
    node('4', 250, 200, {
      label: 'The examples are on',
      strong: 'GitHub',
      href: 'https://github.com/xyflow/xyflow/tree/main/examples',
    }),
    node('5', 250, 325, { label: 'Or check out the other', strong: 'examples' }),
    node('6', 100, 480, { label: 'An', strong: 'output node (not deletable)' }, { type: 'output', deletable: false }),
    node('7', 400, 450, { label: 'Another output node' }, { type: 'output' }),
  ]);

  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', label: 'this is an edge label' },
    { id: 'e1-3', source: '1', target: '3' },
    { id: 'e3-4', source: '3', target: '4', animated: true, label: 'animated edge' },
    { id: 'e4-5', source: '4', target: '5', label: 'edge with arrow head' },
    {
      id: 'e5-6',
      source: '5',
      target: '6',
      type: 'smoothstep',
      deletable: false,
      label: 'smooth step edge (not deletable)',
    },
    {
      id: 'e5-7',
      source: '5',
      target: '7',
      type: 'step',
      animated: true,
      label: 'a step edge',
      style: { stroke: '#f6ab6c' },
      labelStyle: { fill: '#f6ab6c', fontWeight: 700 },
    },
  ]);

  /** Runs in the browser, when the user presses a delete key. */
  protected readonly confirmDelete: OnBeforeDelete = () => confirm('Do you want to remove the selected elements?');

  protected readonly nodeColor = (node: Node): string => background(node) ?? '#fff';

  protected readonly nodeStrokeColor = (node: Node): string => {
    const colors: Record<string, string> = { input: '#0041d0', output: '#ff0072', default: '#1a192b' };
    return background(node) ?? colors[node.type ?? 'default'] ?? '#eee';
  };

  protected say(message: string): void {
    this.message.set(message);
  }

  protected selectionMenu(event: MouseEvent): void {
    event.preventDefault();
    this.say('selection context menu');
  }
}

function background(node: Node): string | undefined {
  const value = typeof node.style === 'object' ? node.style['background'] : undefined;
  return typeof value === 'string' ? value : undefined;
}
