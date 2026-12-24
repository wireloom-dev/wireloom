# ADR-0029: A resize that changes nothing writes nothing

Status: Accepted · Date: 2026-12-23 · Proposed by WP-204

## Context

Upstream ends every press on a resize control with a dimension change that carries the size of the node and
`resizing: false`, also when the node kept its size: a click on the control, a movement along the other axis, or a
resize whose every step `shouldResize` refused. The first time, this adds the field `resizing` to the node. Here a
change of a node is a transaction, so such a click would be a step to undo that does nothing.

## Decision

The gesture writes the closing change only when a step of the resize has changed the node. `(resizeStart)` and
`(resizeEnd)` are emitted for every press, as upstream.

## Consequences

- `(nodeChanges)` is silent for a press that changes nothing, where `onNodesChange` of upstream reports one change.
- A node never has `resizing: false` before it was resized.
- The kernel session is unchanged and returns the change, as upstream. The gesture leaves it out.

## Alternatives considered

- **Write it as upstream.** Undo then has empty steps.
- **Tell the application without a transaction.** There is one write path, and a change that is only emitted is not on it.
