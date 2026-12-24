---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Deletion, the keyboard and what a screen reader hears. Backspace, or the key of `deleteKeyCode`, runs the command `selection.delete`; `FlowDeletion.deleteElements` does the same from code. A delete asks the `beforeDelete` guard, which may be asynchronous or keep a part, is one transaction, and is told by `(edgesDelete)`, `(nodesDelete)` and `(delete)`. Enter or Space selects the node or edge with the focus, Escape deselects it, and the arrow keys move the selected nodes through the command `selection.move`. A node that gets the focus from the keyboard comes into view. `<wire-loom>` has the descriptions nodes and edges refer to and a live region, which says where a node went and whatever `FlowAnnouncer` is given.
