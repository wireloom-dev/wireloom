import { Component } from '@angular/core';
import { injectFlowCommands } from '@wireloom/core';

/** Buttons for the two commands of the plugin. They know the commands, not the plugin. */
@Component({
  selector: 'app-history-buttons',
  template: `
    <button type="button" [disabled]="!canUndo()" (click)="commands.execute('history.undo')">undo</button>
    <button type="button" [disabled]="!canRedo()" (click)="commands.execute('history.redo')">redo</button>
  `,
})
export class HistoryButtons {
  protected readonly commands = injectFlowCommands();
  protected readonly canUndo = this.commands.canExecute('history.undo');
  protected readonly canRedo = this.commands.canExecute('history.redo');
}
