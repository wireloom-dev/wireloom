---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Connections. Dragging from one handle to another adds an edge, and so do two clicks (`connectOnClick`). The line snaps to the nearest handle within `connectionRadius`, and the viewport pans at the side of the flow. `isValidConnection` and `beforeConnect`, or `withGuards()`, decide what is connected. The flow draws the line with `connectionLineType`, `connectionLineStyle`, `connectionLineClass` and its markers, with a component (`connectionLineComponent`) or with `<ng-template wlConnectionLine>`; `wlConnectionLine` gives the path to markup of your own. The command `connection.cancel` gives a connection up, and `injectConnection()` tells what is being connected.
