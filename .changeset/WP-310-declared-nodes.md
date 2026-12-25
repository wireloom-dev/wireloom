---
'@wireloom/primitives': minor
'@wireloom/plugins': patch
---

`NodesState.isDeclared(id)` tells whether a node is defined by `wlNode` in a template. `changeParent()` leaves such a node alone and says so in development, instead of moving it without giving it the parent. `wlGrouping` leaves it alone too, in a flow that has nodes of both kinds.
