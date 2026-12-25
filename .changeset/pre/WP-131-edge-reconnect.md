---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Edge reconnection. With `edgesReconnectable`, or `reconnectable` on an edge (`true`, `"source"` or `"target"`), an end of an edge can be dragged to another handle. The flow rewrites the edge in one transaction and emits `(reconnect)`; in the `controlled` mode it only emits. `beforeReconnect`, also in `withGuards()`, refuses or changes the new edge and may be asynchronous. `(reconnectStart)` and `(reconnectEnd)` tell the edge and how it ended. Custom edges place `<wl-edge-reconnect-anchor>`, or `wlReconnectAnchor` on any element of a headless edge.
