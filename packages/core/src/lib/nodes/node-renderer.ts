import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { NodesState, shallowEqual } from '@wireloom/primitives';
import { NodeWrapper } from './node-wrapper';

/**
 * The nodes, one `NodeWrapper` each. Upstream's `NodeRenderer`.
 *
 * It reads ids and nothing else, so it runs when a node is added, removed, hidden or reordered, and never
 * because one has moved.
 */
@Component({
  selector: 'div[wlKitNodes]',
  imports: [NodeWrapper],
  template: `
    @for (id of ids(); track id) {
      <div wlKitNode [id]="id"></div>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__nodes angular-flow__container' },
})
export class NodeRenderer {
  private readonly nodes = inject(NodesState);

  protected readonly ids = computed(
    () => {
      const hidden = new Set(this.nodes.hiddenIds());
      return hidden.size === 0 ? this.nodes.ids() : this.nodes.ids().filter((id) => !hidden.has(id));
    },
    { equal: shallowEqual },
  );
}
