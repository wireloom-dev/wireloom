---
'@wireloom/primitives': minor
---

Nodes can be dragged, with the mouse, a finger or a pen, alone or as a selection. The options of React Flow work: `nodesDraggable`, `nodeDragThreshold`, `snapToGrid`, `nodeExtent`, `autoPanOnNodeDrag`, `selectNodesOnDrag`, and `draggable`, `extent` and `expandParent` of a node. `wlDragHandle` on an element inside a node makes it the part the node is dragged by. `withDragModifiers()` adds rules of your own, such as an axis lock or helper lines. A drag is one transaction, so it is undone in one step, and `[(nodes)]` is written at most once per frame. The outputs `nodeDragStart`, `nodeDrag`, `nodeDragStop` and the ones for a selection tell of it. Two fingers can drag two nodes.
