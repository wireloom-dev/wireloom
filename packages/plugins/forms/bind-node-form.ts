import { DestroyRef, effect, inject, untracked } from '@angular/core';
import type { AbstractControl, FormGroup } from '@angular/forms';
import { injectNodeData, type Fields, type NodeFormOptions } from './node-data';
import { isSame } from './same';

/**
 * Makes a form group edit the data of a node: each control has the field of `data` with its name. The group is a
 * Reactive Form as any other.
 *
 * The data are the truth. An edit is written at once, as one transaction of the user, and a change from elsewhere
 * (undo, an agent, another participant) is set in its control and is not written again. A control with an error keeps
 * what was typed for itself: the data have the last valid value until the error is gone.
 *
 * What a control was made with stands in for a field the data do not have. Fields without a control stay as they are.
 *
 * @param group - the form group
 * @param options - the node and the label of the edits
 * @returns the same group
 * @throws when there is no flow around the caller, or neither a node nor the option `nodeId`
 *
 * @example
 * ```ts
 * @Component({
 *   imports: [ReactiveFormsModule, WlNoDrag],
 *   template: `<form wlNoDrag [formGroup]="form"><input aria-label="Title" formControlName="title" /></form>`,
 * })
 * class TaskNode {
 *   protected readonly form = bindNodeForm(
 *     new FormGroup({ title: new FormControl('', { nonNullable: true, validators: Validators.required }) }),
 *   );
 * }
 * ```
 */
export function bindNodeForm<Group extends FormGroup>(group: Group, options: NodeFormOptions = {}): Group {
  const controls = (): [string, AbstractControl<unknown>][] => Object.entries(group.controls);
  const valueOf = (control: AbstractControl): unknown => control.getRawValue() as unknown;
  const data = injectNodeData(options, group.getRawValue() as Fields);

  let shown: string | null | undefined;
  /** The data the controls have seen. */
  let seen: Fields = {};
  /** Whether the controls get what the data have, which is no edit. */
  let isFollowing = false;

  const follow = (): void => {
    const id = data.id();
    const now = data.saved();
    if (isFollowing || (now === seen && id === shown)) return;
    const before = seen;
    const isOther = id !== shown;
    shown = id;
    seen = now;
    isFollowing = true;
    try {
      if (isOther) group.reset(now);
      else {
        for (const [name, control] of controls()) {
          // A control that has the value already is left alone: setting it would move the caret.
          if (!isSame(before[name], now[name]) && !isSame(valueOf(control), now[name])) control.patchValue(now[name]);
        }
      }
    } finally {
      isFollowing = false;
    }
  };

  effect(() => {
    data.id();
    data.saved();
    untracked(follow);
  });

  // It tells of every edit, and when an asynchronous rule has made up its mind.
  const edits = group.statusChanges.subscribe(() => {
    if (isFollowing) return;
    untracked(() => {
      // What has changed since and was not rendered yet is no edit either.
      follow();
      if (group.pending || group.errors) return;
      data.write(
        Object.fromEntries(
          controls().flatMap(([name, control]) => (control.invalid ? [] : [[name, valueOf(control)]])),
        ),
      );
      follow();
    });
  });
  inject(DestroyRef).onDestroy(() => {
    edits.unsubscribe();
  });
  return group;
}
