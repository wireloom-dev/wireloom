---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

What the kit did in several ways it does in one. Styles written for React have their units everywhere, so `strokeDasharray: 5` of an edge is `5` and not `5px`. `domAttributes` of nodes and edges follow the same rules: `true` is an attribute without a value, `null` takes away the one of the library, and names with a field of their own are left out. A click on an edge label or an edge toolbar with `selectEdgeOnClick` is a click on the edge: it leaves only that edge selected, and is a change by the user. A part of a plugin can have the same with `selectsEdge: true`.
