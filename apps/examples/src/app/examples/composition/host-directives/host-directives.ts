import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, WlNodeType, type Node } from '@wireloom/core';
import { Grip, NodeButton } from './behaviours';

const boxed = 'angular-flow__node-default';

/**
 * Behaviour of the library packed into components of your own with `hostDirectives`: `app-grip` is a drag
 * handle and `app-node-button` neither drags nor pans, and who uses them writes no directive.
 */
@Component({
  selector: 'app-composition-host-directives',
  imports: [Grip, NodeButton, Wireloom, WlNodeType],
  template: `
    <div class="composition composed-page">
      <wire-loom [(nodes)]="nodes">
        <ng-template wlNodeType="plain" let-node>
          <div class="body">
            <app-node-button>
              <button type="button" (click)="count(node.id)">clicks {{ node.data['count'] }}</button>
            </app-node-button>
          </div>
        </ng-template>
        <ng-template wlNodeType="composed" let-node>
          <app-grip />
          <div class="body">
            <app-node-button>
              <button type="button" (click)="count(node.id)">count {{ node.data['count'] }}</button>
            </app-node-button>
          </div>
        </ng-template>
      </wire-loom>
    </div>
  `,
  styles: `
    .composed-page app-grip {
      display: block;
      padding: 4px 30px;
      background: teal;
      color: #fff;
      cursor: grab;
      font-size: 11px;
    }
    .composed-page app-node-button {
      display: inline-block;
    }
    .composed-page .body {
      padding: 10px;
      text-align: center;
    }
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class HostDirectives {
  protected readonly nodes = signal<Node<{ count: number }>[]>([
    { id: '1', type: 'composed', data: { count: 0 }, position: { x: 100, y: 100 }, className: boxed },
    { id: '2', type: 'plain', data: { count: 0 }, position: { x: 350, y: 100 }, className: boxed },
  ]);

  // The same click selects the node, which the flow writes to the same array. Both are kept.
  protected count(id: string): void {
    this.nodes.update((nodes) =>
      nodes.map((node) => (node.id === id ? { ...node, data: { count: node.data.count + 1 } } : node)),
    );
  }
}
