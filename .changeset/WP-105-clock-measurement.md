---
'@wireloom/primitives': minor
---

Time and measurement: `BrowserClock` and `ManualClock` run everything that waits for a frame in one callback, and `ManualClock.scheduled` tells a test what is pending. The container, the nodes and their handles are measured together, once per frame, independent of the zoom and of class names; `injectUpdateNodeInternals()` asks for a new measurement.
