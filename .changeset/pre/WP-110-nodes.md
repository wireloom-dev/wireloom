---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Nodes are rendered, on the server too. `wlNode` places, hides, measures and registers any element or component, and `injectNodeId()` and `injectNodeContext()` give everything inside it one signal per property. `<wire-loom>` draws its nodes with the classes, attributes, `style` and size of React Flow: the types `default`, `input`, `output` and `group`, component classes in `[nodeTypes]` and templates with `wlNodeType`. `(nodeClick)`, `(nodeDoubleClick)`, `(nodeContextMenu)`, `(nodeMouseEnter)`, `(nodeMouseMove)` and `(nodeMouseLeave)` fire, and `provideNodeBehavior()` runs code for each node.
