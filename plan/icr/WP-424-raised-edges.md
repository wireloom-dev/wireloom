# WP-424: the canvas layer follows the z-index of every edge

Status: done
Requested by: agent-424 on 2026-12-24
Blocks: nothing. It is most of what a drag of one node costs in a large graph

## Need

`CanvasFlow.manyRaised` in `packages/renderers/canvas/canvas-flow.ts` counts the edges that the selection raises, and asks `edges.zIndex(id)` for every edge of the graph to do so. It is a `computed`, so it becomes the consumer of one `computed` for each edge, and Angular polls all of them whenever a node changes.

At 100,000 nodes and 120,000 edges, with 45 nodes in view, one step of a drag of one node has 14.2 ms of script. In the profile 246 of the 289 ms of script are in `consumerPollProducersForChange`, all of it below one signal. A walk through the graph of signals of the running page found it: this `computed`, with 24,001 producers at 20,000 nodes and 24,000 edges. The SVG layer does not have it.

## Smallest change that would work

Ask only the edges that can be raised: the selected ones and the ones at selected nodes.

```diff
   private readonly manyRaised = computed(() => {
-    const { edges } = this.runtime;
+    const { edges, selection } = this.runtime;
+    const candidates = new Set(selection.edgeIds());
+    for (const nodeId of selection.nodeIds()) {
+      for (const { edgeId } of edges.connections({ nodeId })) candidates.add(edgeId);
+    }
     let raised = 0;
-    for (const id of edges.ids()) if (isRaised(edges.zIndex(id)) && ++raised > RAISED_IN_SVG) return true;
+    for (const id of candidates) if (isRaised(edges.zIndex(id)) && ++raised > RAISED_IN_SVG) return true;
     return false;
   });
```

Not built and not measured: the file is not mine. From the profile I expect a step of about 3 to 5 ms instead of 14 at 100,000 nodes, and less memory, because the signals of the edges out of view are not made.

What differs: the edges of the children of a selected group are raised too and are not counted. More than 100 of them would be SVG elements then. That looks the same and is slower.

## Alternatives considered

- Nothing: a drag of one node reaches a frame of 16.7 ms at about 100,000 nodes, on a fast computer.
- A count that the state keeps: exact for groups too, and a change of the contract `EdgesState`.

## Meanwhile

Nothing waits for it.

## Outcome

Accepted, and built with the level of detail of the renderers, as ADR-0034 says.

The children of a selected group need no counting, against what is said above: an edge at a node inside a group has a stacking order that is not a multiple of 1000, so it does not count as raised, neither before nor now. Edges inside of groups were always SVG with `elevateEdgesOnSelect`, however many there are. A test holds that as it is.

Done with the level of detail.
