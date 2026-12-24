# Forms in nodes

A form that edits the `data` of its node: `injectNodeForm()` for Signal Forms, `bindNodeForm()` for Reactive Forms. You write the rules and the fields; reading, writing, undo and other participants are taken care of.

Install `@angular/forms` in the version of your Angular.

::example forms-in-nodes

## Signal Forms

Each field of `data` is a field of the form.

::sample plugins/forms/signal-node.ts

The value of the form is the whole of `data`, so a rule can read a field you do not show. A field that you show and that may be missing in `data` needs a default: without one there is no such field in the form, and `[formField]` throws.

## Reactive Forms

Make the group as always and hand it over. Each control has the field of `data` with its name, and what the control was made with stands in for a field that is missing.

::sample plugins/forms/reactive-node.ts

## Data and drafts

The data of the node are the truth.

| What happens | What the form does |
|---|---|
| You edit a field | It is written at once, in one transaction with the origin `user` and the label `edit`. |
| Undo, an agent or another participant changes the data | The field shows it. Nothing is written back. |
| The value has an error | It **stays in the field and is not written**. The data keep the last valid value, and other fields go on. |
| The error is gone | The value is written. |
| Somebody else changes a field with an error | Their value replaces the draft. |
| An asynchronous rule is asked | Every edit waits for its answer. |
| The form as a whole has an error | Every edit waits, because it is about all of them. |
| An interceptor refuses the write | The value stays in the field, as with an error. |

A field is a top-level key of `data`. An object or a list in it is written as a whole, and only when all of it is valid.

A default is shown and not written. It gets into the data when somebody edits that field.

Only the view of the node with the form runs while you type.

## Undo while typing

Every key is a transaction, so that everybody sees the text grow. For the [history](/guides/plugins-history) join them: `joinFieldEdits` makes one step of what is typed into one field with less than a second in between.

::sample plugins/forms/with-history.ts

A check box and a list are always steps of their own.

If you want fewer transactions, and not only fewer steps, write less often:

| | After a pause | When the field is left |
|---|---|---|
| Signal Forms | `debounce(task.title, 300)` | `debounce(task.title, 'blur')` |
| Reactive Forms | none | `new FormControl('', { updateOn: 'blur' })` |

## Mouse and keys

Put `wlNoDrag` on the form or a field, so that a drag selects text and does not move the node. The keys need nothing: in a text field, a select or an editable element they belong to the field, and neither Backspace nor an arrow key reaches the diagram. A field you have built yourself from other elements needs `wlNoKey` as well.

## Beside the diagram

With `nodeId` the form can be anywhere inside the flow or its provider. It follows the function to another node, and starts there untouched. For `null` it is empty and writes nothing.

::sample plugins/forms/panel.ts

## On the server

The form is rendered with its values, and hydration takes it over without an edit.
