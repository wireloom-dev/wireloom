---
'@wireloom/core': patch
---

The inputs of `<wl-node-resizer>` and `<wl-node-resize-control>` that have a default take `undefined` for it, as a prop of
React Flow does. Before, a limit bound to missing data was `NaN`, and `isVisible` and `autoScale` were `false`.
