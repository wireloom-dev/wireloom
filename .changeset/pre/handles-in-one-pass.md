---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

The classes and attributes of all handles are written in one pass per flow, together with the nodes and edges.
`WlHandle.alsoWrite()` lets a directive on the element of a handle write in the same pass.
