---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Handles. `wlHandle` makes any element inside a node a connection point, and `<wl-handle>` gives it the classes and attributes of upstream. Handles may come, go and change at any time: their node is measured again and its edges follow. Edges between the built-in nodes are drawn, also on the server when the nodes declare their size and handles.
