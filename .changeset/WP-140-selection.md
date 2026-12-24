---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Selection. A click selects a node or an edge, the multi-selection key adds to the selection, and a drag with the selection key, or on the empty pane with `selectionOnDrag`, draws a rectangle that selects what is in it. After it a box around the nodes can be dragged and clicked. `(selectionChange)`, `(selectionStart)`, `(selectionEnd)`, `(selectionClick)`, `(selectionContextMenu)` and the outputs about the pane tell of it, `SelectionState` reads and changes the selection, and the commands `selection.selectAll` and `selection.clear` do so for shortcuts and agents. `wlPane`, `wlSelectionBox` and `wlNodesSelection` bring all of it to markup of your own.
