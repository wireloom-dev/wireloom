import { effect, linkedSignal, signal, untracked } from '@angular/core';
import { form, type FieldTree, type SchemaOrSchemaFn } from '@angular/forms/signals';
import { injectNodeData, type Fields, type NodeFormOptions } from './node-data';
import { isSame } from './same';

/** The options of `injectNodeForm()`. */
export interface NodeSignalFormOptions<Data extends object> extends NodeFormOptions {
  /**
   * What a field shows that the data of the node do not have. It is not written before the user edits the field.
   * A field that is neither here nor in the data does not exist in the form, and `[formField]` cannot be bound to it.
   */
  readonly defaults?: Partial<Data>;
}

/** What the form has: the draft, with what somebody else has changed in the data since. */
function follow(before: Fields, now: Fields, draft: Fields): Fields {
  const next: Record<string, unknown> = { ...now };
  for (const [key, value] of Object.entries(draft)) {
    if (isSame(before[key], now[key]) && Object.hasOwn(before, key) === Object.hasOwn(now, key)) next[key] = value;
    // The very same object where nothing is new, so that nobody hears of it.
    else if (isSame(value, now[key]) && Object.hasOwn(now, key)) next[key] = value;
  }
  const keys = Object.keys(next);
  const isUnchanged =
    keys.length === Object.keys(draft).length && keys.every((key) => Object.is(next[key], draft[key]));
  return isUnchanged ? draft : next;
}

/**
 * A Signal Form that edits the data of a node: each field of `data` is a field of the form. Bind it with
 * `[formField]` as any other form.
 *
 * The data are the truth. An edit is written at once, as one transaction of the user, and a change from elsewhere
 * (undo, an agent, another participant) is in the field at once and is not written again. A field with an error keeps
 * what was typed for itself: the data have the last valid value until the error is gone.
 *
 * @param schema - the rules, as for `form()`
 * @param options - the node, the label of the edits and what stands in for missing data
 * @returns the form. Its value is the whole of `data`, also what no control shows.
 * @throws when there is no flow around the caller, or neither a node nor the option `nodeId`
 *
 * @example
 * ```ts
 * @Component({
 *   imports: [FormField, WlNoDrag],
 *   template: `<input wlNoDrag aria-label="Title" [formField]="form.title" />`,
 * })
 * class TaskNode {
 *   protected readonly form = injectNodeForm<{ title: string }>((task) => {
 *     required(task.title);
 *   });
 * }
 * ```
 */
export function injectNodeForm<Data extends object>(
  schema: SchemaOrSchemaFn<Data> = () => undefined,
  options: NodeSignalFormOptions<Data> = {},
): FieldTree<Data> {
  const data = injectNodeData(options, { ...options.defaults });
  const draft = linkedSignal<{ readonly id: string | null; readonly saved: Fields }, Fields>({
    source: () => ({ id: data.id(), saved: data.saved() }),
    computation: ({ id, saved }, previous) =>
      previous?.source.id === id ? follow(previous.source.saved, saved, previous.value) : saved,
  });
  // The form keeps no copy: it reads this signal, and every edit comes to its `set`.
  const model = draft as unknown as ReturnType<typeof linkedSignal<Data>>;
  const fields = form(model, schema);

  /** An edit that waits for an asynchronous rule. */
  const waiting = signal(false);
  const write = (): void => {
    const state = fields();
    waiting.set(state.pending());
    if (state.pending() || state.errors().length > 0) return;
    const children = fields as unknown as Readonly<Record<string, FieldTree<unknown> | undefined>>;
    data.write(Object.fromEntries(Object.entries(draft()).filter(([key]) => children[key]?.().valid() ?? true)));
  };
  const set = model.set.bind(model);
  model.set = (value) => {
    set(value);
    untracked(write);
  };
  model.update = (change) => {
    model.set(change(untracked(model)));
  };
  effect(() => {
    if (waiting() && !fields().pending()) untracked(write);
  });

  let shown: string | null | undefined;
  effect(() => {
    const id = data.id();
    // What the user has touched was another node.
    if (shown !== undefined && shown !== id)
      untracked(() => {
        fields().reset();
      });
    shown = id;
  });
  return fields;
}
