# WP-333: two things that are awkward in public API, seen while porting the edge examples

Status: done
Requested by: agent-333 on 2026-12-24
Blocks: nothing

## Need

1. Every custom edge that uses `injectEdgeContext()` and a path function writes the same six lines, because the context
   has six signals and `getBezierPath` and its siblings take one object
   (`examples/edges/edge-toolbar/toolbar-edge.ts`, `edge-renderer/input-edge.ts`). React spreads its props.
2. `FlowHarness.connect()` looks for a handle of type `source` and one of type `target`, so it cannot make a connection of
   `connectionMode="loose"` between two source handles. The test uses `node(…).handle(…).connectTo(…)`
   (`examples/edges/pages.spec.ts`).

## Smallest change that would work

1. A signal on the context, or a function, that gives `{ sourceX, sourceY, sourcePosition, targetX, targetY,
   targetPosition }`, for example `edge.ends()`.
2. In the loose mode `connect()` falls back to a handle of the other type with the given id.

## Meanwhile

The examples write the six fields out.

## Outcome

Accepted 2026-12-24. The context of an edge gets the signal `endpoints`, which the path functions take as it is, after the branch `perf/react-level`, which works in the same files. `FlowHarness.connect()` falls back to a handle of the other type in the loose mode, on the branch `chore/examples-suite`.

Done: the signal `endpoints` came with the last part of WP-310, and for the harness see `packages/primitives/testing/harnesses.spec.ts`.
