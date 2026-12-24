import { Component, computed, input } from '@angular/core';
import { Handle, injectConnection, injectInternalNode } from '@wireloom/core';

/** How close to the centre of a node the end of the line is before the node is highlighted. */
const NEAR = 75;

/** A node that lights up while a connection comes near it, and turns green when a drop would connect. */
@Component({
  selector: 'app-snap-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    {{ data().label }}
    <wl-handle type="source" position="bottom" />
  `,
  host: { '[class]': 'state()' },
  styles: `
    :host {
      display: block;
      width: 120px;
      padding: 10px;
      border: 1px solid #222;
      border-radius: 3px;
      background: white;
      color: #222;
      text-align: center;
    }
    :host(.near) {
      background: #f59e0b;
    }
    :host(.snap) {
      background: #10b981;
    }
  `,
})
export class SnapNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ label: string }>();

  private readonly node = injectInternalNode(this.id);
  private readonly connection = injectConnection();

  protected readonly state = computed(() => {
    const connection = this.connection();
    const node = this.node();
    if (!connection.inProgress || !node || connection.fromNode.id === this.id()) return '';
    if (connection.toNode?.id === this.id() && connection.isValid) return 'snap';
    const { x, y } = node.internals.positionAbsolute;
    const dx = connection.to.x - (x + (node.measured.width ?? 0) / 2);
    const dy = connection.to.y - (y + (node.measured.height ?? 0) / 2);
    return Math.hypot(dx, dy) < NEAR ? 'near' : '';
  });
}
