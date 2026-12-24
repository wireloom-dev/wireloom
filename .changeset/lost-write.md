---
'@wireloom/primitives': patch
---

What an application writes to its own array is no longer lost when the flow writes the same array before the next render: a button in a node that the same click selects, a write followed by a call of `injectFlow()`, a write in a guard, in `(nodeDrag)` or right before a key. It holds for `[(nodes)]`, for `[nodes]` with `(nodesChange)`, for edges, and for arrays that pass through other components. To let the write come in, a call that changes nodes or edges renders the application first. In an effect, a render hook or a long loop of calls the array of the application follows with the next render.
