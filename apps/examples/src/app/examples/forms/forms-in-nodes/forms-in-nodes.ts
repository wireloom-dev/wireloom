import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Panel, Wireloom, type CommittedTransaction, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { joinFieldEdits } from '@wireloom/plugins/forms';
import { WlHistory, joinKeyMoves } from '@wireloom/plugins/history';
import { ReactiveTaskNode } from './reactive-task-node';
import { SignalTaskNode } from './signal-task-node';
import { TaskPanel } from './task-panel';

/**
 * Forms that edit the data of their node: a Signal Form, a Reactive Form, and a panel for the selected node. What is
 * typed into one field without a pause is one step of the undo. An invalid value stays in its field.
 */
@Component({
  selector: 'app-forms-in-nodes',
  imports: [Background, Panel, TaskPanel, WlHistory, Wireloom],
  template: `
    <wire-loom
      wlHistory
      [historyGroup]="group"
      fitView
      [fitViewOptions]="{ maxZoom: 1 }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left"><app-task-panel [nodeId]="selected()" /></wl-panel>
      <wl-panel position="bottom-left"
        ><output class="saved">{{ saved() }}</output></wl-panel
      >
    </wire-loom>
  `,
  styleUrl: './forms-in-nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class FormsInNodes {
  protected readonly nodeTypes: NodeTypes = { signal: SignalTaskNode, reactive: ReactiveTaskNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'signal', type: 'signal', data: { title: 'Draft', hours: 2, done: true }, position: { x: 0, y: 0 } },
    { id: 'reactive', type: 'reactive', data: { title: 'Review', hours: 1, done: false }, position: { x: 260, y: 60 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'e', source: 'signal', target: 'reactive' }]);

  protected readonly selected = computed(() => this.nodes().find((node) => node.selected)?.id ?? null);
  /** What the diagram has, which is not always what the fields show. */
  protected readonly saved = computed(() => JSON.stringify(this.nodes().map(({ data }) => data)));

  protected readonly group = (previous: CommittedTransaction, next: CommittedTransaction, elapsed: number): boolean =>
    joinKeyMoves(previous, next, elapsed) || joinFieldEdits(previous, next, elapsed);
}
