import { Component, input, signal } from '@angular/core';
import { Handle, WlNoDrag, Wireloom, injectFlow, type Node } from '@wireloom/core';

type TaskNode = Node<{ title: string; done: boolean }, 'task'>;

@Component({
  selector: 'app-task-node',
  imports: [Handle, WlNoDrag],
  template: `
    <wl-handle type="target" position="left" />
    <label>
      <!-- wlNoDrag: a drag that starts here does not move the node. -->
      <input type="checkbox" wlNoDrag [checked]="data().done" (change)="toggle()" />
      {{ data().title }}
    </label>
    <wl-handle type="source" position="right" />
  `,
})
export class TaskNodeView {
  // The inputs you declare are bound; the other node properties are not passed.
  readonly id = input.required<string>();
  readonly data = input.required<TaskNode['data']>();

  private readonly flow = injectFlow<TaskNode>();

  protected toggle(): void {
    this.flow.updateNodeData(this.id(), { done: !this.data().done });
  }
}

@Component({
  selector: 'app-tasks',
  imports: [Wireloom],
  template: `<wire-loom [(nodes)]="nodes" [nodeTypes]="nodeTypes" fitView />`,
})
export class Tasks {
  protected readonly nodeTypes = { task: TaskNodeView };
  protected readonly nodes = signal<TaskNode[]>([
    { id: '1', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Write the guide', done: false } },
  ]);
}
