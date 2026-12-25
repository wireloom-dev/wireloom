# Custom nodes

Write a component and name it in `[nodeTypes]`. A node whose `type` is that name is drawn by your component.

- Declare the inputs you need: `id`, `data`, `selected`, `dragging`, `positionAbsoluteX` and the other node properties.
- Add `<wl-handle>` where edges connect. Give handles of the same kind an `id`, and name it in `sourceHandle` or `targetHandle` of the edge.
- Put `wlNoDrag` on inputs and buttons, so a press there does not drag the node. `wlNoPan`, `wlNoWheel` and `wlNoKey` do the same for panning, the wheel and keys.
- After a change of handles that the library cannot see, such as a CSS `transform`, call the function of `injectUpdateNodeInternals()`.

::sample task-node.ts

## A template instead

For a small node an `<ng-template wlNodeType="name" [wlNodeTypeOf]="nodes()" let-node>` inside `<wire-loom>` is enough. `wlNodeTypeOf` gives `node` its type; without it `node.data` is an untyped record. A template runs whenever the component that declares it is checked, so with many nodes use a component class, see [Performance](/guides/performance).

## Live

Each kind of node here is a component. A slider writes to the data of its node, and every node behind it shows another picture:

::example light-mixer

A toolbar on the selected node with `<wl-node-toolbar>`, and handles to resize it with `<wl-node-resizer>`:

::example mood-board

Nodes that work: each one reads how far the run is, and the same component draws them all from its data:

::example agent-studio
