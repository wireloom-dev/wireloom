---
'@wireloom/primitives': minor
---

The input of a flow works: one fixed set of listeners for the mouse, fingers, pens and keys, gestures that compete for a pointer by declared rules, `wlNoDrag`, `wlNoPan`, `wlNoWheel` and `wlNoKey`, and `injectInteraction()`. A gesture is added with `provideFlowGesture()` and replaced or removed with `withGestures()`.
