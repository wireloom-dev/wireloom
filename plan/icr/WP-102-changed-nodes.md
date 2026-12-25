# WP-102: tell the edges state which nodes have changed

Status: done
Requested by: agent-102 on 2026-12-23
Blocks: nothing in WP-102; WP-106 needs it to update the spatial index in proportion to what moved

## Need

`EdgesState.takeChangedIds()` names the edges whose end points changed, so it has to know which nodes did. `NodesState.takeChangedIds()` knows, but reading it uses it up, and it belongs to the `SpatialService`. Without that list the edges state can only compare the geometry and the handles of every node that has an edge with what it saw the last time: correct, but as long as the flow is large, once per read of the index while a node is dragged.

## Smallest change that would work

`packages/primitives/src/lib/contracts/edges-state.ts`:

```diff
-  /** The ids of the edges whose end points changed, that came or went since the last call. For the `SpatialService` only. */
-  abstract takeChangedIds(): readonly string[];
+  /**
+   * The ids of the edges whose end points changed, that came or went since the last call. For the
+   * `SpatialService` only.
+   *
+   * @param nodeIds - the nodes that have changed, from `NodesState.takeChangedIds()`. Without them every
+   *   node that has an edge is looked at.
+   */
+  abstract takeChangedIds(nodeIds?: readonly string[]): readonly string[];
```

`DefaultEdgesState` has the parameter already, with tests for both ways. The fake needs no change. The `SpatialService` then calls `edges.takeChangedIds(nodes.takeChangedIds())`. A caller should always pass the list or never do: the comparison without it knows nothing of the calls with it.

## Alternatives considered

- Do nothing: the index stays correct and costs one pass over the connected nodes per frame of a drag.
- A watch per connected node with `createWatch` of `@angular/core/primitives/signals`: precise without a new parameter, but not a public API of Angular, and one watch per node.
- `NodesState` gives each reader its own list of changes: more state for one more reader.

## Meanwhile

Nothing waits. Both ways work in `DefaultEdgesState`; the contract offers only the slower one.

## Outcome

Accepted 2026-12-23 as proposed. WP-106 calls `edges.takeChangedIds(nodes.takeChangedIds())`, always with the list.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/contracts/edges-state.ts`.
