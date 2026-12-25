---
'@wireloom/primitives': patch
---

Two clicks on handles make a connection also with `connectionDragThreshold` 0. As in React Flow, each click then tells `connectStart` and `connectEnd` first, and a drag that comes back to its handle counts as a click on it.
