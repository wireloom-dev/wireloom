---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Pages from a server hydrate without a fault. A page with content in a toolbar, an edge label or a viewport portal
hydrates; a click on a node or an edge from before the hydration is no longer lost; panels, controls, minimaps and a
forced colour scheme keep their place and their colours meanwhile; a toolbar waits until its node or its edge is
measured; and the server asks for no frame. `InputPipeline` has a new method `replay()`, which an implementation of
your own has to add.
