import { Component, signal } from '@angular/core';
import {
  BaseEdge,
  EdgeText,
  MarkerType,
  Panel,
  WlEdgeType,
  Wireloom,
  getBezierPath,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
  type Node,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

const nodes: Node[] = [
  { id: '1', type: 'input', data: { label: 'Input 1' }, position: { x: 250, y: 0 } },
  { id: '2', data: { label: 'Node 2' }, position: { x: 150, y: 100 } },
  { id: '2a', data: { label: 'Node 2a' }, position: { x: 0, y: 180 } },
  { id: '2b', data: { label: 'Node 2b' }, position: { x: -40, y: 300 } },
  { id: '3', data: { label: 'Node 3' }, position: { x: 250, y: 200 } },
  { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 300 } },
  { id: '3a', data: { label: 'Node 3a' }, position: { x: 150, y: 300 } },
  { id: '5', data: { label: 'Node 5' }, position: { x: 250, y: 400 } },
  { id: '6', type: 'output', data: { label: 'Output 6' }, position: { x: 50, y: 550 } },
  { id: '7', type: 'output', data: { label: 'Output 7' }, position: { x: 250, y: 550 } },
  { id: '8', type: 'output', data: { label: 'Output 8' }, position: { x: 525, y: 600 } },
  { id: '9', type: 'output', data: { label: 'Output 9' }, position: { x: 675, y: 500 } },
  { id: '10', type: 'output', data: { label: 'Output 10' }, position: { x: 50, y: 400 } },
  { id: '11', type: 'output', data: { label: 'Output 11' }, position: { x: 825, y: 400 } },
  { id: '12', type: 'output', data: { label: 'Output 12' }, position: { x: 825, y: 300 } },
];

const large = { type: MarkerType.ArrowClosed, width: 40, height: 40 };

const edges: Edge[] = [
  { id: 'e1-2', source: '1', target: '2', label: 'bezier edge (default)' },
  { id: 'e2-2a', source: '2', target: '2a', type: 'smoothstep', label: 'smoothstep edge' },
  { id: 'e2a-2b', source: '2a', target: '2b', type: 'simplebezier', label: 'simple bezier edge' },
  { id: 'e2-3', source: '2', target: '3', type: 'step', label: 'step edge' },
  { id: 'e3-4', source: '3', target: '4', type: 'straight', label: 'straight edge' },
  { id: 'e3-3a', source: '3', target: '3a', type: 'straight', label: 'label only edge', style: { stroke: 'none' } },
  { id: 'e4-5', source: '4', target: '5', animated: true, label: 'animated styled edge', style: { stroke: 'red' } },
  {
    id: 'e5-7',
    source: '5',
    target: '7',
    label: 'label with styled bg',
    labelBgPadding: [8, 4],
    labelBgBorderRadius: 4,
    labelBgStyle: { fill: '#FFCC00', fillOpacity: 0.7 },
    markerEnd: { type: MarkerType.ArrowClosed },
  },
  { id: 'e5-8', source: '5', target: '8', type: 'text-on-path', data: { text: 'text on the path' } },
  { id: 'e5-9', source: '5', target: '9', type: 'label-box', data: { text: 'label in a box' } },
  { id: 'e3a-10', source: '3a', target: '10', type: 'step-label', data: { text: 'step with a label' } },
  {
    id: 'e5-6',
    source: '5',
    target: '6',
    label: 'markers at both ends',
    labelStyle: { fill: 'red', fontWeight: 700 },
    style: { stroke: '#ffcc00' },
    markerStart: { type: MarkerType.ArrowClosed, color: '#ffcc00', orient: 'auto-start-reverse' },
    markerEnd: { type: MarkerType.Arrow, color: '#ffcc00' },
  },
  // The colour of a marker: given, `undefined`, `null` (the colour of the edges) and left out.
  { id: 'e4-11', source: '4', target: '11', label: 'blue marker', markerEnd: { ...large, color: '#0000ff' } },
  { id: 'e4-12', source: '4', target: '12', label: 'marker without a colour', markerEnd: { ...large, color: null } },
];

/**
 * Every built-in edge type, with labels, styles and markers, and three edge types of the application, each an
 * `<ng-template wlEdgeType>`. The last thing an edge or a node reported is written at the top.
 */
@Component({
  selector: 'app-edges',
  imports: [Background, BaseEdge, Controls, EdgeText, MiniMap, Panel, WlEdgeType, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [defaultEdgeOptions]="defaultEdgeOptions"
      defaultMarkerColor="purple"
      snapToGrid
      fitView
      (nodeClick)="say('click node', $event.node.id)"
      (nodeDragStop)="say('drag stop', $event.node.id)"
      (edgeClick)="say('click edge', $event.edge.id)"
      (edgeDoubleClick)="say('double click edge', $event.edge.id)"
      (edgeMouseEnter)="say('enter edge', $event.edge.id)"
      (edgeMouseLeave)="say('leave edge', $event.edge.id)"
    >
      <ng-template wlEdgeType="text-on-path" let-edge>
        <svg:g wlBaseEdge [id]="'path-' + edge.id" [path]="bezier(edge)[0]" />
        <svg:text>
          <svg:textPath [attr.href]="'#path-' + edge.id" startOffset="50%" text-anchor="middle" font-size="12">
            {{ edge.data?.['text'] }}
          </svg:textPath>
        </svg:text>
      </ng-template>
      <ng-template wlEdgeType="label-box" let-edge>
        @let path = bezier(edge);
        <svg:g wlBaseEdge [path]="path[0]" />
        <svg:g
          wlEdgeText
          [x]="path[1]"
          [y]="path[2]"
          [label]="$any(edge.data?.['text'])"
          [labelStyle]="{ fill: 'white' }"
          [labelBgStyle]="{ fill: 'red' }"
          [labelBgPadding]="[2, 4]"
          [labelBgBorderRadius]="2"
        />
      </ng-template>
      <ng-template wlEdgeType="step-label" let-edge>
        @let path = smoothStep(edge);
        <svg:g wlBaseEdge [path]="path[0]" />
        <svg:g
          wlEdgeText
          [x]="path[1]"
          [y]="path[2] - 5"
          [label]="$any(edge.data?.['text'])"
          [labelBgStyle]="{ fill: 'transparent' }"
        />
      </ng-template>
      <wl-minimap />
      <wl-controls />
      <wl-background />
      <wl-panel position="top-left"
        ><output>{{ last() }}</output></wl-panel
      >
    </wire-loom>
  `,
  styles: `
    wire-loom {
      --xy-edge-stroke-width: 1;
      --xy-edge-stroke: #00ff00;
    }
  `,
})
export default class Edges {
  protected readonly nodes = signal(nodes);
  protected readonly edges = signal(edges);
  protected readonly defaultEdgeOptions = { markerEnd: { type: MarkerType.Arrow, color: 'red' } };
  protected readonly last = signal('Nothing yet');

  protected say(what: string, id: string): void {
    this.last.set(`${what} ${id}`);
  }

  protected bezier(edge: EdgeProps): [string, number, number] {
    const [path, x, y] = getBezierPath(edge);
    return [path, x, y];
  }

  protected smoothStep(edge: EdgeProps): [string, number, number] {
    const [path, x, y] = getSmoothStepPath(edge);
    return [path, x, y];
  }
}
