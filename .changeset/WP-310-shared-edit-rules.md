---
'@wireloom/primitives': patch
'@wireloom/plugins': patch
---

The rules for an edit of an agent, which handle an edge gets and how far a node moves, exist once. `@wireloom/plugins/ag-ui` takes them from `@wireloom/primitives/agent-tools`, where they are exported for it and marked `@internal`.
