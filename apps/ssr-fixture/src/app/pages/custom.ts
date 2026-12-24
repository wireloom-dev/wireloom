import { Component, computed, signal } from '@angular/core';
import {
  BaseEdge,
  Handle,
  Wireloom,
  WlEdgeType,
  WlNodeType,
  getStraightPath,
  injectEdgeContext,
  injectNodeContext,
  type Edge,
  type Node,
} from '@wireloom/core';
import { frame, handle } from '../graph';

type Task = Node<{ title: string; steps: string[] }, 'task'>;

/** A node type as a component, with a list in it and without an input. */
@Component({
  selector: 'app-task',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <strong>{{ data().title }}</strong>
    @for (step of data().steps; track step) {
      <em>{{ step }}</em>
    }
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'card' },
})
class TaskNode {
  protected readonly data = injectNodeContext<Task>().data;
}

/** An edge type as a component. */
@Component({
  selector: 'g[appCable]',
  imports: [BaseEdge],
  template: `
    <svg:g wlBaseEdge [path]="path()" />
    <svg:circle r="5" [attr.cx]="edge.sourceX() + 20" [attr.cy]="edge.sourceY()" />
  `,
})
class Cable {
  protected readonly edge = injectEdgeContext();
  protected readonly path = computed(
    () =>
      getStraightPath({
        sourceX: this.edge.sourceX(),
        sourceY: this.edge.sourceY(),
        targetX: this.edge.targetX(),
        targetY: this.edge.targetY(),
      })[0],
  );
}

const [width, height] = [160, 60];
// A custom node has no border.
const size = {
  width,
  height,
  handles: [handle('target', 'left', width, height, 0), handle('source', 'right', width, height, 0)],
};

/** Types of nodes and edges, each as a component and as a template. */
@Component({
  selector: 'app-custom',
  imports: [Handle, Wireloom, WlEdgeType, WlNodeType],
  template: `
    <div class="frame">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="{ task: Task }"
        [edgeTypes]="{ cable: Cable }"
        [width]="frame.width"
        [height]="frame.height"
        fitView
      >
        <ng-template wlNodeType="note" let-node>
          <div class="card">
            <wl-handle type="target" position="left" />
            Note: {{ node.data['text'] }}
            <wl-handle type="source" position="right" />
          </div>
        </ng-template>
        <ng-template wlEdgeType="line" let-edge>
          <svg:path
            class="line"
            [attr.d]="'M' + edge.sourceX + ',' + edge.sourceY + ' L' + edge.targetX + ',' + edge.targetY"
          />
        </ng-template>
      </wire-loom>
    </div>
  `,
  styles: '.line { fill: none; stroke: #36c; }',
})
export class Custom {
  protected readonly frame = frame;
  protected readonly Task = TaskNode;
  protected readonly Cable = Cable;
  protected readonly nodes = signal<Node[]>([
    { ...size, id: 'plan', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Plan', steps: ['one', 'two'] } },
    { ...size, id: 'build', type: 'task', position: { x: 260, y: 90 }, data: { title: 'Build', steps: [] } },
    { ...size, id: 'note', type: 'note', position: { x: 520, y: 0 }, data: { text: 'done' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'plan-build', source: 'plan', target: 'build', type: 'cable' },
    { id: 'build-note', source: 'build', target: 'note', type: 'line' },
  ]);
}
