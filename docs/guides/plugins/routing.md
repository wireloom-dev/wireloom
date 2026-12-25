# Routed edges

`@wireloom/routing` leads edges around nodes, draws the ones that share a line side by side, and puts a bridge where two cross.

```sh
npm install @wireloom/routing@next
```

[`withEdgeRouting()`](/reference/routing#withEdgeRouting) takes the routers by edge type. An edge takes part with its `type`, like with a built-in one:

::sample plugins/routing/around-nodes.ts

::example routed-edges

## What happens when a node moves

The ways are computed in the step that moves the node, in every frame of a drag. So the edge, the hit test and undo always agree: with [`wlHistory`](/guides/plugins-history) an undo brings back the node and the ways in one step. Only edges near the change are routed again.

The corners are in `pathOptions.points` of the edge. They are part of your data, and are saved with it. In a flow with `controlled` they come with `(edgeChanges)` at the same time as the positions; if you do not take them over, the edge stays where it was.

When you write an array yourself, the ways follow after the next render, in a transaction of their own with the origin `derived` and the label `route`. Undo does not count it.

## Options

::sample plugins/routing/options.ts

| Option | Of | What it does | Default |
|---|---|---|---|
| `clearance` | `orthogonalRouter()` | the distance to the nodes; less where there is not enough space, down to a quarter | 20 |
| `gap` | `withEdgeRouting()` | the distance between edges side by side, 0 leaves them on each other | 10 |
| `bridge` | `withEdgeRouting()` | the radius of a bridge, 0 draws none | 5 |
| `avoid` | `withEdgeRouting()` | which nodes the edges go around | all that are visible |

`pathOptions.borderRadius` of an edge is the radius of its corners.

Name all routers of a flow in one call. Edges of another call are neither kept apart from these nor bridged.

Edges that use the same handle leave it together and part after a few steps. Where the nodes leave little space, edges move closer together than `gap`. Of two edges that cross, the horizontal one has the bridge.

## When there is no way

| Situation | What is drawn |
|---|---|
| A node lies on top of a handle | the edge goes through that node, and around the others |
| A handle is closed in by nodes | the simplest shape at right angles, through what is in the way |
| An end is inside a group | the edge goes through the border of the group, and around everything else |
| The way is more than 6,400 px away from both nodes | the simple shape |
| The router throws an error | the simple shape; the error goes to the `ErrorHandler`, once for each router |

A node that is hidden or has no size yet is not in the way.

## In a worker

With thousands of nodes, or with a slow router of your own, let the search run in a worker. **Your application makes the worker**, because its build has to see this line:

::sample plugins/routing/in-a-worker.ts

::sample plugins/routing/routing.worker.ts

While the worker computes, an edge keeps its way and its two ends follow the nodes. So during a drag an edge may cross a node for a moment. Drawing edges side by side and the bridges stay in the page. The worker starts with the first edge and ends with the flow.

For a drag you rarely need it. In the example below `orthogonalRouter()` takes about a third of a frame with 1,000 nodes and about half of one with 5,000. The time depends on how far the edges of the dragged node reach, and less on the number of nodes.

::example routed-edges-large

## A router of your own

A router gets one edge with the nodes around it as plain data, and returns the corners:

::sample plugins/routing/own-router.ts

- The answer may depend on the request only. Undo relies on getting the same way for the same places.
- Return `null` when there is no way in `area`; you are asked again with a larger one.
- Return an `area` of your own when the way depends on less than you were given. Then fewer moves ask you again.
- Return a promise when the answer comes later.

It runs in a worker with [`serveRouter()`](/reference/routing-worker#serveRouter) unchanged. Slanting lines are fine; they are neither moved apart nor bridged.

If the points come from somewhere else, such as a layout engine, register the path function alone: `withEdgePaths({ routed: routedEdgePath })`.

## On the server

The edges are routed on the server too, for nodes that have a `width`, a `height` and `handles`. A router in a worker is not asked there: those edges get the simple shape, and their way in the browser. No worker starts.
