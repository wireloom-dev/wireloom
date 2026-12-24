import { Component, signal } from '@angular/core';
import { Wireloom, type CommittedTransaction, type Node, type NodeTypes } from '@wireloom/core';
import { joinFieldEdits } from '@wireloom/plugins/forms';
import { WlHistory, joinKeyMoves } from '@wireloom/plugins/history';
import { TaskFormNode } from './signal-node';

@Component({
  selector: 'app-tasks-with-history',
  imports: [WlHistory, Wireloom],
  template: `<wire-loom wlHistory [historyGroup]="group" [nodeTypes]="nodeTypes" [(nodes)]="nodes" />`,
})
export class TasksWithHistory {
  protected readonly nodeTypes: NodeTypes = { task: TaskFormNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Draft' } },
  ]);

  protected readonly group = (previous: CommittedTransaction, next: CommittedTransaction, elapsed: number): boolean =>
    joinKeyMoves(previous, next, elapsed) || joinFieldEdits(previous, next, elapsed);
}
