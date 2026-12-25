import { Component, signal } from '@angular/core';
import { Wireloom, type Node, type NodeTypes } from '@wireloom/core';
import { WlHistory } from '@wireloom/plugins/history';
import { TaskFormNode } from './signal-node';

@Component({
  selector: 'app-tasks-with-history',
  imports: [WlHistory, Wireloom],
  template: `<wire-loom wlHistory [nodeTypes]="nodeTypes" [(nodes)]="nodes" />`,
})
export class TasksWithHistory {
  protected readonly nodeTypes: NodeTypes = { task: TaskFormNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Draft' } },
  ]);
}
