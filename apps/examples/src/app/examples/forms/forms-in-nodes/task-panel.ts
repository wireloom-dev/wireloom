import { Component, ViewEncapsulation, input } from '@angular/core';
import { FormField, required } from '@angular/forms/signals';
import { injectFlow } from '@wireloom/core';
import { injectNodeForm } from '@wireloom/plugins/forms';
import { injectHistory } from '@wireloom/plugins/history';
import type { Task } from './task';

/** Beside the diagram: a form for the selected node, undo, and a change that is not made in a field. */
@Component({
  selector: 'app-task-panel',
  imports: [FormField],
  template: `
    <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">undo</button>
    <button type="button" (click)="renameByOther()">somebody else renames both</button>
    @if (nodeId()) {
      <label>Title of the selected task <input [formField]="form.title" /></label>
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class TaskPanel {
  readonly nodeId = input<string | null>(null);

  protected readonly history = injectHistory();
  protected readonly form = injectNodeForm<Task>(
    (task) => {
      required(task.title);
    },
    { nodeId: this.nodeId, defaults: { title: '' } },
  );
  private readonly flow = injectFlow();

  protected renameByOther(): void {
    this.flow.transact(
      () => {
        this.flow.updateNodeData('signal', { title: 'Theirs' });
        this.flow.updateNodeData('reactive', { title: 'Theirs' });
      },
      { origin: 'remote' },
    );
  }
}
