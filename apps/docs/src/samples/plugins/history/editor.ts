import { Component, signal } from '@angular/core';
import {
  Panel,
  Wireloom,
  provideWireloom,
  withKeymap,
  type CommittedTransaction,
  type Edge,
  type Node,
} from '@wireloom/core';
import { WlHistory, injectHistory, joinFieldEdits, joinKeyMoves } from '@wireloom/plugins/history';

@Component({
  selector: 'app-undo-buttons',
  template: `
    <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">Undo</button>
    <button type="button" [disabled]="!history.canRedo()" (click)="history.redo()">Redo</button>
  `,
})
export class UndoButtons {
  protected readonly history = injectHistory();
}

@Component({
  selector: 'app-editor-with-history',
  imports: [Panel, UndoButtons, WlHistory, Wireloom],
  // Redo on another key. `null` takes a key away.
  providers: [provideWireloom(withKeymap({ 'Mod+Shift+z': null, 'Alt+z': 'history.redo' }))],
  template: `
    <wire-loom
      wlHistory
      [historyLimit]="50"
      [historyFilter]="filter"
      [historyGroup]="group"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-panel position="top-left"><app-undo-buttons /></wl-panel>
    </wire-loom>
  `,
})
export class EditorWithHistory {
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'Move me' } }]);
  protected readonly edges = signal<Edge[]>([]);

  /** What the application computes is no step. */
  protected readonly filter = ({ meta }: CommittedTransaction): boolean => meta.label !== 'computed';

  /** Everything typed without a pause of a second is one step. */
  protected readonly group = (previous: CommittedTransaction, next: CommittedTransaction, elapsed: number): boolean =>
    joinKeyMoves(previous, next, elapsed) ||
    joinFieldEdits(previous, next, elapsed) ||
    (elapsed < 1000 && previous.meta.label === 'rename' && next.meta.label === 'rename');
}
