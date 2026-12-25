# WP-106: the nodes state says when handles change and when a drag starts

Status: done
Requested by: agent-106 on 2026-12-23
Blocks: nothing in the brief; two answers of the `SpatialService` stay old until this is there, see "Need"

## Need

`NodesState.takeChangedIds()` and `geometryEpoch` leave out two things a spatial index depends on:

- **Handles.** `NodeEntities.measure` writes new handle bounds without a note when the size stays the same, as after `updateNodeInternals`; new `node.handles` in the data are not noted either. The index of the handles and the lines of the edges then keep the old place, so `handlesNear` and `edgesAt` can miss a handle or an edge until the node moves. `EdgesState.geometryEpoch`, which "counts the changes to end points", is not counted up either, although `endpoints(id)` changes.
- **`dragging`.** A dragged node is in every rectangle, as upstream. A node whose `dragging` becomes `true` in a change that does not move it, for example one that is held back by its extent, is not noted and can be culled.

Both were reproduced against the real states:

- `a` (100 by 40) is measured with a handle at x 0, `handlesNear` is asked, then `a` is measured with the same size and the handle at x 90: `nodes.handles('a')` says 90, `handlesNear({ x: 92, y: 7 }, 5)` finds nothing.
- With `gridNodes(1000)`, `{ type: 'position', id: 'n900', dragging: true }` without a position: `nodesIn` of the visible part does not have `n900`. In a flow of a few nodes it does, because the grid then looks at every node.

`endpoints(id)`, `handles(id)` and `SpatialService.nodeIndex` with `getClosestHandle` are right today, so connecting (WP-130) does not depend on this.

## Smallest change that would work

Not tried, because the file is not mine. `linear-reference.spec.ts` leaves the two cases out (the comments in `measure` and `drag` name this file); with the change the two early returns can go.

`packages/primitives/src/lib/state/nodes/node-entities.ts`:

```diff
   'parentId',
   'hidden',
+  'handles',
+  'dragging',
 ] as const satisfies readonly (keyof Node)[];
```

```diff
-      if (handles && !sameHandleBounds(slot.bounds && untracked(slot.bounds), handles)) boundsOf(slot).set(handles);
+      if (handles && !sameHandleBounds(slot.bounds && untracked(slot.bounds), handles)) {
+        this.changed.add(id);
+        moved = true;
+        boundsOf(slot).set(handles);
+      }
```

And the words in `contracts/nodes-state.ts`: `geometryEpoch` "counts the changes to geometry, handles and the set of nodes", `takeChangedIds` "the nodes that moved, changed their size or their handles, started or stopped being dragged, came or went".

## Alternatives considered

- Do nothing: the two gaps above stay.
- The spatial service follows `handles(id)` of every node: a watch per node, which the brief forbids.
- The spatial service listens to `transaction` and `transactionFrame`: it hears of `dragging`, but not of measured handles and not in a controlled flow.

## Meanwhile

The entry of a node looks up its handles and `dragging` when an index asks, so a node that has been measured or dropped is judged rightly at once, also without a note. The two gaps are in the report.

## Outcome

Accepted 2026-12-23 as proposed. The property test covers both cases now.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/state/nodes/node-entities.ts`.
