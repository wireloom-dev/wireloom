---
'@wireloom/primitives': minor
---

`SpatialService` answers what is where: nodes in a rectangle or at a point, handles near a point, edges at a point or in a rectangle, and which nodes and edges are in view for `onlyRenderVisibleElements`. The indexes are made when something first asks, from the factory of `withSpatialIndex()`. As in xyflow, an edge is in view when the box around its two nodes is, so an edge that curves out of that box is left out while a part of it could still be seen.
