import { Component, ViewEncapsulation, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Handle, WlNoDrag } from '@wireloom/core';
import { bindNodeForm } from '@wireloom/plugins/forms';
import type { Task } from './task';

/** The same task with a Reactive Form. */
@Component({
  selector: 'app-reactive-task-node',
  imports: [Handle, ReactiveFormsModule, WlNoDrag],
  template: `
    <wl-handle type="target" position="top" />
    <strong>Reactive Form</strong>
    <form wlNoDrag class="fields" [formGroup]="form">
      <label>Title <input formControlName="title" /></label>
      <label>Hours <input type="number" formControlName="hours" /></label>
      <label><input type="checkbox" formControlName="done" /> Done</label>
    </form>
    @if (form.controls.title.invalid) {
      <p class="error">A task needs a title.</p>
    }
    @if (form.controls.hours.invalid) {
      <p class="error">At least one hour.</p>
    }
    <wl-handle type="source" position="bottom" />
  `,
  host: { class: 'task' },
  encapsulation: ViewEncapsulation.None,
})
export class ReactiveTaskNode {
  readonly data = input.required<Task>();

  protected readonly form = bindNodeForm(
    new FormGroup({
      title: new FormControl('', { nonNullable: true, validators: (control) => Validators.required(control) }),
      hours: new FormControl(1, { nonNullable: true, validators: Validators.min(1) }),
      done: new FormControl(false, { nonNullable: true }),
    }),
  );
}
