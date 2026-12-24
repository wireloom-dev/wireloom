---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Edges. `wlEdge` has the end points, the path and the label position of an edge as signals, for every type registered with `withEdgePaths()`, and `injectEdgeContext()` has everything else. `wlEdgeLayer` hosts the renderer of a package and falls back to SVG. The kit draws the five built-in types with markers and labels, hosts `[edgeTypes]` and `<ng-template wlEdgeType>`, and has `g[wlBaseEdge]` and `g[wlEdgeText]` for custom edges. The outputs `(edgeClick)`, `(edgeDoubleClick)`, `(edgeContextMenu)`, `(edgeMouseEnter)`, `(edgeMouseMove)` and `(edgeMouseLeave)` are emitted.
