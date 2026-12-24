import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, type CommittedTransaction, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlHistory, joinKeyMoves } from '@wireloom/plugins/history';
import { HistoryTools } from './history-tools';
import { NoteNode } from './note-node';

const isRename = ({ meta }: CommittedTransaction): boolean => meta.label === 'rename';

/**
 * Undo and redo. Move, connect, delete or type into a note, then take it back with the buttons or the keys. What
 * "somebody else" does is not yours: undo leaves it alone.
 */
@Component({
  selector: 'app-history-undo-redo',
  imports: [Background, HistoryTools, Panel, WlHistory, Wireloom],
  template: `
    <wire-loom
      wlHistory
      [historyLimit]="50"
      [historyGroup]="group"
      fitView
      [fitViewOptions]="{ maxZoom: 1 }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left"><app-history-tools /></wl-panel>
    </wire-loom>
  `,
  styleUrl: './history-undo-redo.css',
  encapsulation: ViewEncapsulation.None,
})
export default class HistoryUndoRedo {
  protected readonly nodeTypes: NodeTypes = { note: NoteNode };
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'note', data: { text: 'Draft' }, position: { x: 0, y: 0 } },
    { id: '2', type: 'note', data: { text: 'Review' }, position: { x: 250, y: 100 } },
    { id: '3', type: 'note', data: { text: 'Publish' }, position: { x: 0, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: '1-2', source: '1', target: '2' }]);

  /** What is typed into one note without a pause is one step. */
  protected readonly group = (previous: CommittedTransaction, next: CommittedTransaction, elapsed: number): boolean =>
    joinKeyMoves(previous, next, elapsed) ||
    (elapsed < 1000 && isRename(previous) && isRename(next) && previous.nodeChanges[0]?.id === next.nodeChanges[0]?.id);
}
