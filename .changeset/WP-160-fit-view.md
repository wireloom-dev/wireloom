---
'@wireloom/primitives': minor
---

Fit view works. A flow with `fitView` shows all its nodes from the first frame in which they are visible, with the padding and the `fitViewOptions` of React Flow. When `width`, `height` and the sizes of the nodes are given, the HTML of the server is fitted already and hydration does not move it. A fit on demand waits until the nodes it needs are measured, sees nodes the application has written in the same handler, and its promise says whether the viewport arrived; calls that overlap share one promise. The command `viewport.fitView` does the same for keys and agents. `setCenter()`, `fitBounds()`, `getIntersectingNodes()` and `isNodeIntersecting()` have the results of React Flow, except that a node without a size overlaps nothing.
