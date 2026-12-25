# Performance

## What the library does for you

- A drag of one node writes one signal per move and runs that node and its edges.
- One write of one edge works out one line.
- Nodes that move together, in a drag of a selection or in `animateNodes()`, are one step per frame. An edge between them gets another path and nothing else of it runs.
- A flow has the same number of pointer, key and wheel listeners with three nodes as with a thousand.

## What you can do

1. Use component classes in `[nodeTypes]` for large flows. A template declared in your component runs for every node of its type whenever that component is checked.
2. If you want templates, declare them in a small component of their own inside `<wire-loom>` that does not read the nodes.
3. Read the position, the size and `dragging` from `injectNodeContext()` instead of declaring them as inputs.
4. Keep `nodeTypes` and `edgeTypes` the same object.
5. Use `injectNodesData()` where only the data matters; it does not notify on moves.
6. Try `onlyRenderVisibleElements` when most of the diagram is off the screen. Nodes are then made as they come into view. When you drag a selection, the nodes that leave the view go as well, except the one under the pointer.
7. Give nodes `initialWidth` and `initialHeight` when you know them.
8. With tens of thousands of nodes, look at the [spatial indexes](/guides/plugins-spatial-index).

::sample large-flow.ts

## Measure your own flow

Profile a production build with your node types: the cost of a large flow is mostly what your templates do.
