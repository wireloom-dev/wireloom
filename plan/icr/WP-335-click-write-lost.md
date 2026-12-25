# WP-335: a write from a click inside a node is lost to the selection of the same click

Status: done
Requested by: agent-335 on 2026-12-24
Blocks: nothing; the example writes through `injectFlow()`
Concerns: WP-101 (nodes state), WP-110 (nodes)

## Need

With `[(nodes)]="nodes"`, a button inside a node that is not selected yet writes into the signal of the application:

```html
<button (click)="nodes.update(countUp)">count</button>
```

The write is lost. The same click bubbles to the node, which selects it, and that transaction is made from the array the
flow still has: the input of the flow gets the new value only with the next change detection. The model then emits the old
data with `selected: true`. A second click works, because nothing is selected then. React Flow does not lose the write,
because `applyNodeChanges` runs in a functional update.

Reproduced in Chromium with a node template and a built application, on `examples/composition/host-directives` as it was
before it used `updateNodeData`. It applies to any write of the application between a render and a transaction of the flow
in the same event.

## Smallest change that would work

The nodes and edges state read the model of the application when a transaction is applied, or the write back of a
transaction is a `model.update()` that applies the changes to the value the model has then.

## Alternatives considered

Tell applications to write only through `injectFlow()`: `[(nodes)]` invites the other way.

## Outcome

Accepted 2026-12-24 as a fault that has to be repaired before 1.0. The model of the flow has the old array too until the next change detection, so reading it is not enough; the design is worked out on the branch `fix/lost-write`.

Done, checked in the review of WP-310: see `packages/core/src/lib/flow/written-by-both.spec.ts`.
