import { Component } from '@angular/core';
import { injectHistory } from '@wireloom/plugins/history';

/** Undo and redo. They bring the ways of the edges back with the nodes. */
@Component({
  selector: 'app-undo-buttons',
  template: `
    <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">undo</button>
    <button type="button" [disabled]="!history.canRedo()" (click)="history.redo()">redo</button>
  `,
})
export class UndoButtons {
  protected readonly history = injectHistory();
}
