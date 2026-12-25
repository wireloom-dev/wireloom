# Performance

## What the library does for you

- A drag of one node writes one signal per move and runs that node and its edges.
- One write of one edge works out one line.
- Nodes that move together, in a drag of a selection or in `animateNodes()`, are one step per frame. An edge between them gets another path and nothing else of it runs.
- A flow has the same number of pointer, key and wheel listeners with three nodes as with a thousand.
- New nodes are measured before they are painted. No frame shows them hidden, without their edges, or in a view that `fitView` has yet to move.

## What you can do

1. Use component classes in `[nodeTypes]` for large flows. A template declared in your component runs for every node of its type whenever that component is checked.
2. If you want templates, declare them in a small component of their own inside `<wire-loom>` that does not read the nodes.
3. Read the position, the size and `dragging` from `injectNodeContext()` instead of declaring them as inputs.
4. Keep `nodeTypes` and `edgeTypes` the same object.
5. Use `injectNodesData()` where only the data matters; it does not notify on moves.
6. Try `onlyRenderVisibleElements` when most of the diagram is off the screen. Nodes are then made as they come into view. When you drag a selection, the nodes that leave the view go as well, except the one under the pointer.
7. Give nodes `initialWidth` and `initialHeight` when you know them.
8. With tens of thousands of nodes, look at the [spatial indexes](/guides/plugins-spatial-index).
9. Angular renders in the frame after an event. If a flow that opens on a click has to be there as soon as it can, call `ApplicationRef.tick()` in the handler, after the signal is written. That saves up to one frame.

::sample large-flow.ts

## Many edges, or many nodes in view

These come with `@wireloom/renderers` and `@wireloom/compute`. None of them changes a template.

| When | Use |
|---|---|
| About a thousand edges or more | [`provideCanvasEdgeLayer()`](/guides/plugins-renderer-canvas) draws them on a canvas |
| Tens of thousands of edges | [`provideWebglEdgeLayer()`](/guides/plugins-renderer-webgl) draws them on the graphics card |
| Thousands of nodes seen from far away | `levelOfDetail` of either layer: below a zoom the nodes are pictures without elements |
| A force layout that holds up the page | [compute kernels](/guides/plugins-compute) run it in a worker |

- Some edges stay SVG, for example those with a component, a template or a class of their own.
- A node that is a picture cannot be clicked, and a screen reader does not find it. Read [what that takes away](/guides/plugins-renderer-canvas#small-nodes-as-pictures) first.
- `onlyRenderVisibleElements` helps close up. Far out, with thousands of edges in view, it can make a pan slower than the pictures alone.
- The server sends SVG with either layer.

## What each feature costs

What a feature adds to the same flow without it, at 1,000 nodes and about as many edges. Times are milliseconds of the main thread. A dash means that nothing was found: the difference was within what the runs differ among themselves.

| Feature | Bytes, gzip | First render | A drag step | A pan step |
|---|---|---|---|---|
| Nothing, for comparison | | 340 | 10 | 15 |
| `<wl-background>` | 1,138 | – | – | – |
| `<wl-controls>` | 1,889 | -3 | – | – |
| `<wl-minimap>` | 4,774 | +60 | +1.1 | +1.9 |
| `<wl-node-toolbar>` in every node, open in one | 1,113 | +23 | +0.2 | – |
| Nodes from a template, not a component | 140 | -25 | +1.2 | – |
| `onlyRenderVisibleElements`, all nodes in view | 0 | +16 | +0.5 | +3.3 |
| `onlyRenderVisibleElements`, close up | 0 | -47 | -2.0 of 4.3 | -3.1 of 6.0 |
| Canvas edges | 12,068 | -37 | +0.9 | – |
| WebGL edges | 19,850 | -26 | +1.3 | +0.7 |
| `levelOfDetail` with canvas edges, nodes as pictures | 12,068 | -56 | not possible | -11.3 |
| `withSpatialIndex(packedRTree)` | 1,952 | – | -0.3 | -0.4 |
| `wlHistory` | 2,882 | – | – | – |
| `wlHelperLines` | 3,952 | +8 | +0.4 | – |
| `wlLasso`, switched on and not in use | 3,907 | – | – | not measured |
| All edges routed at right angles | 9,704 | +128 | +10 of 13 | – |

- **Animated edges cost while nobody does anything.** With all edges `animated`, the main thread was busy for 0.8 s of every second. Without them it rests. Animate the few that matter.
- With a few hundred edges a canvas saves little. It pays with many, as the section above says.
- The spatial index is for tens of thousands of nodes. At 1,000 it makes hardly a difference.

The numbers are medians of seven rounds in Chromium, a production build, the page with the feature and the page without it in turns. Chromium painted in software, and work on a graphics card is not in them. **Another machine has other numbers.** To see yours, run this in the repository of the library:

```sh
node e2e/bench/run.mjs --features
```

## Measure your own flow

Profile a production build with your node types: the cost of a large flow is mostly what your templates do.
