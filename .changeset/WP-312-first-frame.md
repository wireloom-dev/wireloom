---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

New nodes are measured in the tick that makes them, as in React Flow. No frame shows them hidden, without their edges, or in a view that `fitView` has yet to move, and they are seen up to 30 ms earlier. A size that changes later still arrives about a frame later.
