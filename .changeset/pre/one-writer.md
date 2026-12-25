---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

The elements of nodes and edges are written in one pass per flow, which keeps the first render of a large flow
short. `WlNodeView.alsoWrite()` lets a directive on the element of a node write in the same pass.
