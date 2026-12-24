---
'@wireloom/renderers': minor
---

Edges on a canvas. `provideCanvasEdgeLayer()` from `@wireloom/renderers/canvas` draws the edges of a flow on a 2D canvas instead of in SVG, without a change to a template. Edges with a component, a template or a class stay in SVG beside them. Clicks, reconnecting, the keyboard and screen readers work as before, the server still sends SVG, and with `levelOfDetail` small nodes become rectangles.
