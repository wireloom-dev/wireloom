# ADR-0035: A node that a drag only carries along has an element in view only

Status: Accepted · Date: 2026-12-24 · Concerns: [ADR-0011](0011-angular-native-engine.md)

## Context

With `onlyRenderVisibleElements`, xyflow renders every node that is being dragged, wherever it is. The reason is the node under the pointer: when its element goes, the drag ends. But a drag of a selection marks all of its nodes as dragged, so a drag of 1,000 selected nodes makes 1,000 elements and writes them at each step, although some 45 can be seen (WP-424).

## Decision

The drag says which nodes it carries along with the pressed one. The spatial index treats those as any other node, not as one that is in every rectangle. So `visibleNodeIds` names them only while a part of them is in view, and `nodesIn()` only when they are in the rectangle. These keep their element everywhere, as in xyflow:

- the node under the pointer;
- a node without a size or without measured handles, because it has to be rendered to be measured;
- a node with `dragging: true` that no drag of the library carries: a plugin or an application that drags by itself has a reason for the flag that we do not know.

The queries of the kernel answer as before. Without `onlyRenderVisibleElements` the same elements exist as before.

## Consequences

- The component of a carried node is destroyed when it leaves the view and made again when it comes back, as when the pane is panned. Its state in the component is lost, as it is there.
- A list of the elements during a drag differs from the one of xyflow. No test of upstream looks at it.
