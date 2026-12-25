---
'@wireloom/plugins': minor
---

`@wireloom/plugins/spatial-index`: three indexes for very large graphs, each switched on with `withSpatialIndex()`. `packedRTree` for graphs that are mostly looked at, `dynamicRTree` for crowded layouts in which nodes come and go, and `hierarchicalGrid` for large groups over small nodes. They give the answers of the default index, in the same order.
