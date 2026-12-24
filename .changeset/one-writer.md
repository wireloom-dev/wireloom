---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

Large flows appear sooner: with 5000 nodes the first render takes about a fifth less time. The elements of nodes and edges are written in one pass per flow and not by an effect in each. `WlNodeView.alsoWrite()` lets a directive on the element of a node write in the same pass.
