import { Component, ViewEncapsulation, input } from '@angular/core';
import { FormField, min, required } from '@angular/forms/signals';
import { Handle, WlNoDrag } from '@wireloom/core';
import { injectNodeForm } from '@wireloom/plugins/forms';
import type { Task } from './task';

/** A task with a Signal Form. */
@Component({
  selector: 'app-signal-task-node',
  imports: [FormField, Handle, WlNoDrag],
  template: `
    <wl-handle type="target" position="top" />
    <strong>Signal Form</strong>
    <div wlNoDrag class="fields">
      <label>Title <input [formField]="form.title" /></label>
      <label>Hours <input type="number" [formField]="form.hours" /></label>
      <label><input type="checkbox" [formField]="form.done" /> Done</label>
    </div>
    @for (error of form().errorSummary(); track error.kind) {
      <p class="error">{{ error.message }}</p>
    }
    <wl-handle type="source" position="bottom" />
  `,
  host: { class: 'task' },
  encapsulation: ViewEncapsulation.None,
})
export class SignalTaskNode {
  readonly data = input.required<Task>();

  protected readonly form = injectNodeForm<Task>((task) => {
    required(task.title, { message: 'A task needs a title.' });
    min(task.hours, 1, { message: 'At least one hour.' });
  });
}
