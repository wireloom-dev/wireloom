---
'@wireloom/layout': minor
---

Automatic layout. `injectAutoLayout()` puts the nodes in order with an engine you choose, lets them travel there and makes one step of undo of it; with `auto` it follows the changes of the graph. Children are arranged inside their parent. There are adapters for dagre, ELK, d3-hierarchy and d3-force, each in an entry point of its own with its library as an optional peer. `workerEngine()` and `serveLayout()` run any engine in a worker, and `LayoutEngine` is the contract for one of your own.
