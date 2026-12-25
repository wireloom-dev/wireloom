# WP-418: the rules for an agent's edits, once

Status: done
Requested by: agent-418 on 2026-12-24
Blocks: nothing, nice to have

## Need

`@wireloom/plugins/ag-ui` applies the changes an agent makes to the shared state by the rules of the tool `graph.patch`: which handle an edge is attached to, and how far a node may be moved. `packages/primitives/agent-tools/handle-of.ts` and the moving part of `graph-edit.ts` have these rules and are private, so the plugin has them a second time in `end-of-edge.ts` and `shared-state.ts`. Two copies drift apart.

## Smallest change that would work

Export two functions from `packages/primitives/agent-tools/public-api.ts`, marked `@internal` if they shall not be public for applications:

- `handleOf(type, nodeId, handleId, …)`, as it is.
- `placeNodes(moves)` or the loop of `GraphEdit` that moves nodes by levels, taking `{ id, position }[]`.

The plugin then drops its copies.

## Alternatives considered

- Applying a delta through the tool `graph.patch`: it skips what does not fit and does the rest, and a delta is all or nothing.
- Do nothing: the two copies have tests on both sides, but a change of a rule has to be made twice.

## Meanwhile

The copies work and are tested.

## Outcome

Accepted for later, as a note of WP-310: the rules move to one place, marked `@internal`.

Done 2026-12-24 in WP-310. `@wireloom/primitives/agent-tools` exports `handleOf()` as it was and `injectMoveOf()`, which moves one node; both are `@internal`. The order by levels stays in the plugin, because the tool moves one node at a time.
