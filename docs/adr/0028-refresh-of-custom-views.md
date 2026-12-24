# ADR-0028: What refreshes the views of all nodes

Status: Accepted · Date: 2026-12-23 · Proposed by WP-110, amends [ADR-0019](0019-custom-type-context.md)

## Context

ADR-0019 found that an input update of one custom node never re-runs the list of nodes, and that a template costs less than a component. Its spike did not bind the array of nodes in the template of the page. An application does: `<wire-loom [(nodes)]="nodes">` reads the signal in the page and in an input of `<wire-loom>`, so both are refreshed by every change of a node. Two things follow.

1. **Templates.** Angular refreshes an embedded view that is shown somewhere else whenever the view that declares it is refreshed. An `<ng-template wlNodeType>` in the page is therefore run for every node of its type on every change of one node.
2. **Bound inputs.** An update of a bound input marks every ancestor as dirty. Nothing happens at once, as ADR-0019 says. The next refresh of `<wire-loom>` finds the mark and runs the list of nodes.

Moving one of 10,000 nodes with `[(nodes)]`, Chromium, development build with its extra checks, one run on a shared machine. Read the order, not the numbers.

| Node type | Median of 30 moves |
|---|---|
| built-in | 1.1 ms |
| component that declares only `data` | 2.7 ms |
| component that declares `positionAbsoluteX` | 9.3 ms |
| template declared in the page | 21.5 ms |

## Decision

- The mechanism of ADR-0019 stands. Nothing in the public API of Angular prevents either effect.
- The documentation recommends, for flows with many nodes: component classes in `[nodeTypes]`; templates in a small component of their own inside `<wire-loom>`, which does not read the nodes; and `injectNodeContext()` instead of an input for the position, the size and `dragging`.
- WP-120 has the same two effects with edges.

## Evidence

`packages/core/src/lib/nodes/custom-types.spec.ts`: "runs again only when something it reads has changed, in a component that does not read the nodes", "runs with the page that declares it, which is what Angular does with every template", "does not run on a drag or a selection, nor does a node view that reads only the data".

## Alternatives considered

- Detach the views and refresh them by hand: needs `detectChanges`, which this library never calls.
- Do not bind the inputs that change during a drag: they are names of xyflow, and a missing input is a surprise. The cost is only paid by who declares them.
