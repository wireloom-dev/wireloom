---
'@wireloom/core': patch
---

With `onlyRenderVisibleElements` and a renderer for the edges, a pan with thousands of edges in view is faster. When the nodes are pictures (`levelOfDetail`) it takes a quarter of the time. The renderer gets the edges around the view as well and keeps them until one in view is missing. Edges in SVG are the same as before.
