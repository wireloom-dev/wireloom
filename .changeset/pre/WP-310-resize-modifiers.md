---
'@wireloom/kernel': minor
'@wireloom/primitives': minor
'@wireloom/plugins': patch
---

`withResizeModifiers()` adds steps to a resize, as `withDragModifiers()` does to a drag. They run before the limits of the control. The helper lines use it, so `(resize)` and `(resizeEnd)` tell the snapped size, and a snap no longer passes `minWidth`, `maxWidth`, `minHeight` or `maxHeight`.
