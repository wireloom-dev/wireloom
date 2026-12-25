# WP-106: say in the shared files what the spatial service answers

Status: done
Requested by: agent-106 on 2026-12-23
Blocks: nothing. US-106-01 asks that the documentation of culling states the rule for edges; it is on `DefaultSpatialService` and in the changeset, but not where an application developer looks

## Need

Four sentences in files that are not mine. No type changes.

## Smallest change that would work

- `types/options.ts` and `flow/wl-flow.ts`, `onlyRenderVisibleElements`, after the first sentence: "An edge counts as visible when the box around its two nodes is, as in xyflow: an edge that curves out of that box is left out while a part of it could still be seen. A node that has not been measured or is being dragged is always rendered."
- `types/extensions.ts`, `SpatialIndexFactory`: "Makes a spatial index. Called when a flow first needs one: for its nodes, for their handles and for its edges." It says "once for the nodes and once for the edges" now.
- `contracts/spatial-service.ts`, `handlesNear`: "`x` and `y` of a handle are its centre in flow coordinates, as in `getClosestHandle`."
- `contracts/spatial-service.ts`, `visibleNodeIds` and `visibleEdgeIds`: "As in xyflow a hidden node is only left out with the option on, and a hidden edge never is: its view renders nothing." The invariant "hidden elements are left out" then holds for the questions.

## Alternatives considered

Leaving hidden edges out of `visibleEdgeIds` would follow every edge in the list, or need a list of hidden edges in `EdgesState`.

## Meanwhile

The implementation does what these sentences say, and its own documentation says so.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/types/options.ts`.
