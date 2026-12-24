import { Component, ViewEncapsulation } from '@angular/core';
import { Wireloom, Handle, WlNodeType, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';

/**
 * A handle may have content that sticks out of the node. Drag from the round button to another node: it is
 * part of the source handle.
 */
@Component({
  selector: 'app-nodes-detached-handle',
  imports: [Background, Handle, Wireloom, WlNodeType],
  template: `
    <div class="nodes detached-page">
      <wire-loom fitView [defaultNodes]="initialNodes" [defaultEdges]="[]" [connectionRadius]="10">
        <ng-template wlNodeType="default">
          <wl-handle type="target" position="left" />
          <div>Custom node</div>
          <wl-handle type="source" position="right">
            <button type="button" class="detached" aria-label="Connect from here">➡️</button>
          </wl-handle>
        </ng-template>
        <wl-background variant="lines" />
      </wire-loom>
    </div>
  `,
  styles: `
    .detached-page .detached {
      position: absolute;
      top: 50%;
      left: 1rem;
      width: 2rem;
      height: 2rem;
      border: 0;
      border-radius: 50%;
      transform: translateY(-50%);
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DetachedHandle {
  protected readonly initialNodes: Node[] = [
    { id: '1', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 50, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 450, y: 100 } },
  ];
}
