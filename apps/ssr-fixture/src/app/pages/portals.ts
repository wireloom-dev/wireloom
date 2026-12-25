import { Component, computed, signal } from '@angular/core';
import {
  BaseEdge,
  EdgeLabel,
  EdgeLabelRenderer,
  Handle,
  Panel,
  ViewportPortal,
  Wireloom,
  getBezierPath,
  injectEdgeContext,
  injectNodeContext,
  type Edge,
  type Node,
} from '@wireloom/core';
import { EdgeToolbar } from '@wireloom/core/edge-toolbar';
import { NodeToolbar } from '@wireloom/core/node-toolbar';
import { frame, handle } from '../graph';

type Tools = Node<{ label: string }, 'tools'>;

/** A node with a toolbar that is there always. */
@Component({
  selector: 'app-tools',
  imports: [Handle, NodeToolbar],
  template: `
    <wl-node-toolbar [isVisible]="true" position="top">
      <button type="button" (click)="presses.set(presses() + 1)">Tool of {{ node.id() }}: {{ presses() }}</button>
    </wl-node-toolbar>
    <wl-handle type="target" position="left" />
    {{ node.data().label }}
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'card' },
})
class ToolsNode {
  protected readonly node = injectNodeContext<Tools>();
  protected readonly presses = signal(0);
}

/** An edge with everything an edge can put into another layer. */
@Component({
  selector: 'g[appLabelled]',
  imports: [BaseEdge, EdgeLabel, EdgeLabelRenderer, EdgeToolbar],
  template: `
    <svg:g wlBaseEdge [path]="path().line" />
    <wl-edge-label [x]="path().x" [y]="path().y" selectEdgeOnClick>
      <span class="label">Label of {{ edge.id() }}</span>
    </wl-edge-label>
    <wl-edge-label-renderer>
      <span class="free">Free label of {{ edge.id() }}</span>
    </wl-edge-label-renderer>
    <wl-edge-toolbar [isVisible]="true" [x]="path().x" [y]="path().y + 40">
      <button type="button" (click)="presses.set(presses() + 1)">Tool of {{ edge.id() }}: {{ presses() }}</button>
    </wl-edge-toolbar>
  `,
})
class LabelledEdge {
  protected readonly edge = injectEdgeContext();
  protected readonly presses = signal(0);
  protected readonly path = computed(() => {
    const [line, x, y] = getBezierPath({
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      sourcePosition: this.edge.sourcePosition(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
      targetPosition: this.edge.targetPosition(),
    });
    return { line, x, y };
  });
}

const [width, height] = [140, 50];
const size = {
  width,
  height,
  type: 'tools',
  handles: [handle('target', 'left', width, height, 0), handle('source', 'right', width, height, 0)],
};

/** Content in every layer: labels and toolbars from inside nodes and edges, and what is beside them. */
@Component({
  selector: 'app-portals',
  imports: [NodeToolbar, Panel, ViewportPortal, Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="{ tools: ToolsNode }"
        [edgeTypes]="{ labelled: LabelledEdge }"
        [width]="frame.width"
        [height]="frame.height"
        fitView
      >
        <wl-viewport-portal><i class="front">In front of the nodes</i></wl-viewport-portal>
        <wl-viewport-portal target="back"><i class="back">Behind the edges</i></wl-viewport-portal>
        <wl-node-toolbar [nodeId]="['b', 'c']" [isVisible]="true" position="bottom">
          <b>Toolbar of two nodes</b>
        </wl-node-toolbar>
        <wl-panel position="bottom-left"><u>Panel</u></wl-panel>
      </wire-loom>
    </div>
  `,
})
export class Portals {
  protected readonly frame = frame;
  protected readonly ToolsNode = ToolsNode;
  protected readonly LabelledEdge = LabelledEdge;
  protected readonly nodes = signal<Node[]>([
    { ...size, id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { ...size, id: 'b', position: { x: 380, y: 0 }, data: { label: 'B' } },
    { ...size, id: 'c', position: { x: 380, y: 160 }, data: { label: 'C' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', source: 'a', target: 'b', type: 'labelled' },
    { id: 'a-c', source: 'a', target: 'c', type: 'labelled' },
  ]);
}
