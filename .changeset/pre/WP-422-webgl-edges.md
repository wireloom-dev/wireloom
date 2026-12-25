---
'@wireloom/renderers': minor
---

Edges on the graphics card. `provideWebglEdgeLayer()` from `@wireloom/renderers/webgl` draws the lines and markers of the built-in edge types with WebGL2, for graphs with tens of thousands of edges. It has the options, the pointer, the keyboard, the labels and the small nodes of `provideCanvasEdgeLayer()`. Without WebGL2, and while the browser has taken the graphics card away, the canvas draws the edges.

On the canvas, an edge whose `interactionWidth` grows while the edge stays where it is now reacts in the whole new width.
