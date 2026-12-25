import { Component, computed, inject, signal } from '@angular/core';
import * as background from '@wireloom/core/background';
import * as controls from '@wireloom/core/controls';
import * as edgeToolbar from '@wireloom/core/edge-toolbar';
import * as minimap from '@wireloom/core/minimap';
import * as nodeResizer from '@wireloom/core/node-resizer';
import * as nodeToolbar from '@wireloom/core/node-toolbar';
import { MarkerType, type Edge, type InternalNode, type Node } from '@wireloom/kernel';
import * as primitives from '@wireloom/primitives';
import { renderOnServer, testNode, watchParts } from '../../../../primitives/src/lib/testing-internal';
import * as kit from '../../public-api';
import {
  BaseEdge,
  BezierEdge,
  ConnectionLineTemplate,
  EdgeLabel,
  EdgeLabelRenderer,
  EdgeReconnectAnchor,
  Handle,
  Panel,
  SimpleBezierEdge,
  SmoothStepEdge,
  StepEdge,
  StraightEdge,
  ViewportPortal,
  WlEdgeType,
  WlNodeType,
  Wireloom,
  injectEdgeContext,
} from '../../public-api';
import { ConnectionLine } from '../connection-line/connection-line';
import { NodesSelection } from '../selection/nodes-selection';
import { SelectionBox } from '../selection/selection-box';

/** Those of the primitives have a page of their own in their package. */
const ofPrimitives = new Set<unknown>(Object.values(primitives));
const ownParts = Object.fromEntries(Object.entries(kit).filter(([, value]) => !ofPrimitives.has(value)));
const notRendered = watchParts(ownParts, background, controls, edgeToolbar, minimap, nodeResizer, nodeToolbar);

const [width, height] = [100, 40];

/** An edge with everything that is written inside an edge. */
@Component({
  selector: 'g[appEdge]',
  imports: [BaseEdge, EdgeLabel, EdgeLabelRenderer, EdgeReconnectAnchor, edgeToolbar.EdgeToolbar],
  template: `
    <svg:g wlBaseEdge [path]="path()" label="own" [labelX]="50" [labelY]="50" />
    <wl-edge-label x="1" y="2">label</wl-edge-label>
    <wl-edge-label-renderer>rendered label</wl-edge-label-renderer>
    <wl-edge-reconnect-anchor type="target" [position]="{ x: 0, y: 0 }" />
    <wl-edge-toolbar [isVisible]="true" x="1" y="2">edge toolbar</wl-edge-toolbar>
  `,
})
class CustomEdge {
  private readonly edge = injectEdgeContext();
  protected readonly path = computed(() => `M${String(this.edge.sourceX())},0L1,1`);
}

/** Shows a connection, which no server has, so that the content of the line is there too. */
@Component({ selector: 'app-connecting', template: '' })
class Connecting {
  constructor() {
    inject(primitives.ConnectionState).set({
      inProgress: true,
      isValid: null,
      from: { x: 50, y: 39 },
      fromHandle: { id: null, nodeId: 'card', type: 'source', position: 'right', x: 90, y: 15, width: 10, height: 10 },
      fromPosition: 'right',
      fromNode: testNode('card', 0, 0) as InternalNode,
      to: { x: 300, y: 200 },
      toHandle: null,
      toPosition: 'left',
      toNode: null,
      pointer: { x: 300, y: 200 },
    });
  }
}

/** Every built-in edge outside of a layer, as a custom edge may use it. */
const ends = '[sourceX]="0" [sourceY]="0" [targetX]="50" [targetY]="50"';

@Component({
  selector: 'app-page',
  imports: [
    BezierEdge,
    Connecting,
    ConnectionLine,
    ConnectionLineTemplate,
    Handle,
    NodesSelection,
    Panel,
    SelectionBox,
    SimpleBezierEdge,
    SmoothStepEdge,
    StepEdge,
    StraightEdge,
    ViewportPortal,
    Wireloom,
    WlEdgeType,
    WlNodeType,
    background.Background,
    controls.ControlButton,
    controls.Controls,
    controls.WlControlsBefore,
    minimap.MiniMap,
    minimap.MiniMapNodeTemplate,
    nodeResizer.NodeResizeControl,
    nodeResizer.NodeResizer,
    nodeToolbar.NodeToolbar,
  ],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [edgeTypes]="{ custom: CustomEdge }"
      width="800"
      height="600"
      fitView
    >
      <ng-template wlNodeType="card">
        <wl-handle type="target" position="left" />card<wl-handle type="source" position="right" />
        <wl-node-resizer />
        <wl-node-resize-control position="bottom-right" />
        <wl-node-toolbar [isVisible]="true">node toolbar</wl-node-toolbar>
      </ng-template>
      <ng-template wlEdgeType="link"><svg:path d="M0,0L2,2" /></ng-template>
      <ng-template wlConnectionLine><svg:path d="M0,0L3,3" /></ng-template>
      <app-connecting />
      <svg wlKitConnectionLine></svg>
      <div wlKitNodesSelection></div>
      <div wlKitSelectionBox></div>
      <svg>
        <svg:g wlBezierEdge ${ends} />
        <svg:g wlSimpleBezierEdge ${ends} />
        <svg:g wlSmoothStepEdge ${ends} />
        <svg:g wlStepEdge ${ends} />
        <svg:g wlStraightEdge ${ends} />
      </svg>
      <wl-background />
      <wl-controls>
        <wl-control-button wlControlsBefore command="viewport.zoomIn">+</wl-control-button>
      </wl-controls>
      <wl-minimap pannable zoomable />
      <wl-minimap position="top-right">
        <ng-template wlMiniMapNode><svg:circle r="3" /></ng-template>
      </wl-minimap>
      <wl-panel position="top-center">panel</wl-panel>
      <wl-viewport-portal>in the viewport</wl-viewport-portal>
    </wire-loom>
  `,
})
class Page {
  protected readonly CustomEdge = CustomEdge;
  protected readonly nodes = signal<Node[]>(
    ['input', 'default', 'output', 'group', 'card'].map((type, at) => ({
      id: type,
      type,
      position: { x: at * 200, y: 0 },
      data: { label: type },
      width,
      height,
      selected: at < 2,
      handles: [
        { type: 'target', position: 'left', x: 0, y: 15, width: 10, height: 10 },
        { type: 'source', position: 'right', x: 90, y: 15, width: 10, height: 10 },
      ],
    })),
  );
  protected readonly edges = signal<Edge[]>(
    ['default', 'straight', 'step', 'smoothstep', 'simplebezier', 'custom', 'link'].map((type) => ({
      id: type,
      type,
      source: 'input',
      target: 'card',
      label: type,
      markerEnd: { type: MarkerType.Arrow },
      reconnectable: true,
    })),
  );
}

describe('a page with every component and directive of the kit', () => {
  it('renders on the server, and leaves the browser, the clock and the input alone', async () => {
    const html = await renderOnServer(Page);
    for (const text of ['node toolbar', 'edge toolbar', 'rendered label', 'in the viewport', 'panel']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('d="M0,0L2,2"');
    expect(html).toContain('d="M0,0L3,3"');
  });

  it('leaves none out', () => {
    expect(notRendered()).toEqual([]);
  });
});
