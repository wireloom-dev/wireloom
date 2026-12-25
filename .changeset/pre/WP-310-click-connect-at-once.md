---
'@wireloom/primitives': patch
---

Two clicks on handles make a connection also with `connectionDragThreshold` 0, where each click tells `connectStart` and `connectEnd` first. As in React Flow 13.1.0, a drag that comes back to its handle starts no such connection, and a handle that is no end keeps the class `connectionindicator` when it is clicked first.
