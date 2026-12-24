import { Component } from '@angular/core';
import { FormField, min, required } from '@angular/forms/signals';
import { WlNoDrag } from '@wireloom/core';
import { injectNodeForm } from '@wireloom/plugins/forms';

interface Task {
  title: string;
  hours: number;
}

@Component({
  selector: 'app-task-form-node',
  imports: [FormField, WlNoDrag],
  template: `
    <div wlNoDrag>
      <input aria-label="Title" [formField]="form.title" />
      <input aria-label="Hours" type="number" [formField]="form.hours" />
    </div>
  `,
})
export class TaskFormNode {
  protected readonly form = injectNodeForm<Task>(
    (task) => {
      required(task.title);
      min(task.hours, 1);
    },
    // For a node whose data have no `hours` yet.
    { defaults: { hours: 1 } },
  );
}
