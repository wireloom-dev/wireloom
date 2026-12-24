# State modes

Who owns the nodes and the edges? Say it with the binding.

| Binding | Mode | The flow |
|---|---|---|
| `[(nodes)]` | two-way | applies changes and writes the array back |
| `[nodes]` | one-way | keeps its own copy; a new array from you replaces it |
| `[defaultNodes]` | default | takes it once |
| `controlled` with `[nodes]` | controlled | changes nothing; you apply each changeset |

`[(edges)]`, `[edges]` and `[defaultEdges]` work the same way.

## See the changes first

In every mode `(nodeChanges)` and `(edgeChanges)` fire before anything is applied. The handler gets a `NodeChangeset` or `EdgeChangeset` that it may filter or rewrite.

Do not mix up `(nodeChanges)`, the changeset, with `(nodesChange)`, the output of the `nodes` model, which carries the new array.

## Controlled

Use it with a store, such as NgRx or a service with signals. A connection is not added for you: handle `(connect)`.

::sample controlled-editor.ts

`changeset.applyTo(nodes)` returns the new array for a store of your own.

## Live

Untick the box to see a controlled flow that is not applying anything.

::example controlled-uncontrolled
