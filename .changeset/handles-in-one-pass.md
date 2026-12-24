---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

Flows with many handles appear a little sooner. The classes and attributes of the handles are written in the one pass per flow that writes the nodes and edges, and not by an effect in each handle. `WlHandle.alsoWrite()` lets a directive on the element of a handle write in the same pass.
