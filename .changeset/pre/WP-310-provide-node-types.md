---
'@wireloom/primitives': minor
'@wireloom/core': minor
'@wireloom/plugins': minor
---

`provideNodeTypes()` registers the node types of a plugin, so an application does not have to pass them. `wlFreehand` uses it: `[nodeTypes]="freehandNodeTypes"` is only needed for a flow that shows strokes without the directive. `provideExtension()`, which such functions are made of, is public.
