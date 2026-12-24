import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { WlNoDrag } from '@wireloom/core';
import { bindNodeForm } from '@wireloom/plugins/forms';

@Component({
  selector: 'app-task-group-node',
  imports: [ReactiveFormsModule, WlNoDrag],
  template: `
    <form wlNoDrag [formGroup]="form">
      <input aria-label="Title" formControlName="title" />
      <input aria-label="Hours" type="number" formControlName="hours" />
    </form>
  `,
})
export class TaskGroupNode {
  protected readonly form = bindNodeForm(
    new FormGroup({
      title: new FormControl('', { nonNullable: true, validators: (control) => Validators.required(control) }),
      hours: new FormControl(1, { nonNullable: true, validators: Validators.min(1) }),
    }),
  );
}
