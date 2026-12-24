import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Handle, Panel, WlDragHandle, WlNodeType, type Node } from '@wireloom/core';

/** A node that is dragged only by the part that has `wlDragHandle`. The node type is a template. */
@Component({
  selector: 'app-nodes-drag-handle',
  imports: [Handle, Panel, Wireloom, WlDragHandle, WlNodeType],
  template: `
    <div class="nodes grip-page">
      <wire-loom
        [(nodes)]="nodes"
        [nodeDragThreshold]="0"
        (nodeClick)="message.set('clicked node ' + $event.node.id)"
        (nodeDragStop)="message.set('dropped node ' + $event.node.id)"
      >
        <ng-template wlNodeType="dragHandleNode">
          <wl-handle type="target" position="left" />
          <div class="grip-row">Only draggable here → <span wlDragHandle class="grip"></span></div>
          <wl-handle type="source" position="right" />
        </ng-template>
        <wl-panel position="top-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styles: `
    .grip-page .grip-row {
      display: flex;
      align-items: center;
    }
    .grip-page .grip {
      display: inline-block;
      width: 25px;
      height: 25px;
      margin-left: 5px;
      border-radius: 50%;
      background: teal;
      cursor: grab;
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DragHandle {
  protected readonly message = signal('');
  protected readonly nodes = signal<Node[]>([
    {
      id: '2',
      type: 'dragHandleNode',
      data: {},
      position: { x: 200, y: 200 },
      style: { border: '1px solid #ddd', padding: '20px 40px' },
    },
  ]);
}
