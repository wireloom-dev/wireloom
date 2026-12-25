---
'@wireloom/routing': minor
---

Edge routing. `withEdgeRouting()` leads the edges of the types you name around nodes, draws edges that share a line side by side and puts bridges where they cross. The ways are written in the step that moves a node, so undo takes them back with it, and only edges near the change are routed again. `orthogonalRouter()` finds the ways, `workerRouter()` and `serveRouter()` run it or a router of your own in a worker, and `EdgeRouter` is the contract.
