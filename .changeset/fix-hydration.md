---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Pages from a server hydrate cleanly, also with content in a toolbar, an edge label or a viewport portal. A click
on a node or an edge before the hydration counts, panels, controls, minimaps and a forced colour scheme keep
their place and their colours meanwhile, a toolbar waits until its node or edge is measured, and the server asks
for no frame. An `InputPipeline` of your own implements `replay()`.
