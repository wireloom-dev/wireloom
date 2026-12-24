---
'@wireloom/primitives': minor
---

Edges are a signal per edge: the end points of an edge are worked out again only when one of its two nodes or the edge itself changes. Edges are bound two-way, one-way, as an initial value or controlled; `defaultEdgeOptions` are filled in on reading; `injectEdges()`, `injectEdge()`, `injectEdgesData()` and `injectNodeConnections()` are available; and edges with a missing node or handle are reported.
