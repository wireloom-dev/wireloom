---
'@wireloom/primitives': minor
---

The nodes of a flow: one signal per node, with position, size, stacking order and handles computed when somebody reads them, so moving a node costs that node and what is inside it. An array can be bound two-way, one-way, as an initial value or controlled, and a new array refreshes only the nodes that are different in it. Measured sizes and handles belong to the id of a node and survive a replaced array. `(nodesInitialized)` fires each time all nodes have been measured, and a measured child with `expandParent` grows its parent in the same transaction. `injectNodesData()` accepts a missing id and returns `null` without a node.
