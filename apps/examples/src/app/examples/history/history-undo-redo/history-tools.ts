import { Component } from '@angular/core';
import { injectFlow } from '@wireloom/core';
import { injectHistory } from '@wireloom/plugins/history';

/** The buttons of the history, and one that does what a colleague would do on another computer. */
@Component({
  selector: 'app-history-tools',
  template: `
    <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">undo</button>
    <button type="button" [disabled]="!history.canRedo()" (click)="history.redo()">redo</button>
    <button type="button" (click)="history.clear()">forget</button>
    <button type="button" (click)="moveByOther()">somebody else moves Publish</button>
  `,
})
export class HistoryTools {
  protected readonly history = injectHistory();
  private readonly flow = injectFlow();

  protected moveByOther(): void {
    this.flow.transact(
      () => {
        this.flow.updateNode('3', ({ position }) => ({ position: { x: position.x + 30, y: position.y } }));
      },
      { origin: 'remote' },
    );
  }
}
