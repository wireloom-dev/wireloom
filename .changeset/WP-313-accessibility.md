---
'@wireloom/kernel': minor
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Accessibility. Nodes, the flow and the box around a selection have names, and every text the library speaks comes from the message table. `withMessages()` has new keys: `flow.ariaLabel`, `attribution.ariaLabel`, `node.ariaLabel`, `node.ariaRoleDescription`, `edge.ariaLabel`, `edge.ariaRoleDescription`, `selection.ariaLabel`, `selection.ariaLiveMessage`, `connect.ariaLiveMessage`, `delete.ariaLiveMessage`, `controls.zoom.ariaLiveMessage` and `command.<id>` for the name of a control button. An object of the type `FlowMessages` has to have them; one for `withMessages()` does not.

Selections, connections, deletions and the zoom of the controls are announced. After a deletion with the keyboard the focus goes to the next node or edge. A pannable minimap takes the focus and the arrow keys move the view. An edge outside the view that gets the focus is brought in. With reduced motion the viewport moves without a transition. The attribution and a selected edge in dark mode have more contrast, and `prefers-contrast: more` gives stronger lines.
