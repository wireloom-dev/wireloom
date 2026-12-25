---
'@wireloom/routing': minor
'@wireloom/plugins': minor
'@wireloom/primitives': minor
---

`workerRouter()`, `serveRouter()` and `RouterPort` come from `@wireloom/routing/worker`. The history makes one step of what is typed into one field of a node without being asked; `joinFieldEdits` has moved from `@wireloom/plugins/forms` to `@wireloom/plugins/history`. `injectEdgeContext()` has the signal `endpoints`, with the six values the path functions take: `getBezierPath(this.edge.endpoints())`.
