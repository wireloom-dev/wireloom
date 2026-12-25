---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Resizing nodes. `wlResizeControl` makes any element a control for a side or a corner of a node, with limits, the aspect ratio, one direction and a veto for every step. `<wl-node-resizer>` and `<wl-node-resize-control>` of `@wireloom/core/node-resizer` have the look of xyflow. A resize is one transaction, and cancelling it restores the start. `position` of `wlResizeControl` is `undefined` when it is not given; `controlPosition` has the side or corner that holds.
