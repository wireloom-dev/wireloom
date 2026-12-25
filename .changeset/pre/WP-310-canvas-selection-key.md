---
'@wireloom/primitives': minor
'@wireloom/renderers': patch
---

A click with the selection key on an edge of the canvas is always a click on that edge, as on an edge in SVG. Before, it was one on the pane when the pointer arrived and pressed within a frame. The `click` of a `GestureClaim` may return `true` for it: the browser's click is then reported for no part.
