import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { NodesState, SpatialService } from '@wireloom/primitives';
import { NodeSurroundings } from './node-surroundings';
import { NodeWrapper } from './node-wrapper';
import { listsOf, without } from './shown-ids';

/**
 * The nodes, one `NodeWrapper` each. Upstream's `NodeRenderer`.
 *
 * It reads ids and nothing else, so it runs when a node is added, removed, hidden or reordered, or with
 * `onlyRenderVisibleElements` comes into view, and never because one has moved.
 */
@Component({
  selector: 'div[wlKitNodes]',
  imports: [NodeWrapper],
  template: `
    @for (list of lists(); track list) {
      @for (id of ids(); track id) {
        <div wlKitNode [id]="id"></div>
      }
    }
  `,
  encapsulation: ViewEncapsulation.None,
  providers: [NodeSurroundings],
  host: { class: 'angular-flow__nodes angular-flow__container' },
})
export class NodeRenderer {
  private readonly nodes = inject(NodesState);
  private readonly visible = inject(SpatialService).visibleNodeIds;

  protected readonly ids = computed(() => without(this.visible(), new Set(this.nodes.hiddenIds())));

  protected readonly lists = listsOf(this.ids);
}
