---
'@wireloom/primitives': minor
---

`wlNodeView` and `wlEdgeView` show a node or an edge that is in the flow already, from an array or from `addNodes()`:
they take `[id]` only and define nothing. `wlNode` and `wlEdge` always define what they show, and the token
`ENTITY_ORIGIN` is gone.
