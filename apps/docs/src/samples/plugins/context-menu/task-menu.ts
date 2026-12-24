import { Component, signal } from '@angular/core';
import { Wireloom, injectFlow, provideFlowCommand, type FlowCommand, type Node } from '@wireloom/core';
import { WlContextMenu, WlMenu, WlMenuItem, type ContextMenuTarget } from '@wireloom/plugins/context-menu';

const remove: FlowCommand<ContextMenuTarget, void> = {
  id: 'tasks.remove',
  execute: ({ nodes, edges }) => {
    void injectFlow().deleteElements({ nodes: nodes.map((id) => ({ id })), edges: edges.map((id) => ({ id })) });
  },
};

@Component({
  selector: 'app-tasks',
  imports: [WlContextMenu, WlMenu, WlMenuItem, Wireloom],
  providers: [provideFlowCommand(remove)],
  template: `
    <wire-loom [(nodes)]="nodes" [wlContextMenu]="{ node: nodeMenu, pane: paneMenu }" />

    <ng-template #nodeMenu>
      <div wlMenu #menu="wlMenu" class="menu" aria-label="Task">
        <button wlMenuItem="viewport.fitView" [wlMenuInput]="{ nodeIds: menu.target().nodes }">Zoom to</button>
        <div role="separator"></div>
        <button wlMenuItem="tasks.remove">Delete</button>
      </div>
    </ng-template>

    <ng-template #paneMenu>
      <div wlMenu class="menu" aria-label="Canvas">
        <button wlMenuItem="selection.selectAll">Select all</button>
        <button wlMenuItem (activate)="addAt($event)">Add a task here</button>
      </div>
    </ng-template>
  `,
})
export class Tasks {
  protected readonly nodes = signal<Node[]>([{ id: '1', position: { x: 0, y: 0 }, data: { label: 'Plan' } }]);

  protected addAt({ position }: ContextMenuTarget): void {
    this.nodes.update((nodes) => [...nodes, { id: String(nodes.length + 1), position, data: { label: 'New' } }]);
  }
}
