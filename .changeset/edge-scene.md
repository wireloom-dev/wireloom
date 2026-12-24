---
'@wireloom/primitives': minor
'@wireloom/core': minor
'@wireloom/renderers': minor
---

Edges on a canvas follow a change at the cost of what has changed. A dragged node writes only its own edges, a selected edge keeps its line, and a page without server content does not make the SVG of edges the canvas draws. An edge layer of your own is provided with `provideEdgeLayer(() => new MyLayer())`; it replaces the token `EDGE_LAYER`. An application without such a layer no longer ships the code that works for one.
