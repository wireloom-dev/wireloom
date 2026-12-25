---
'@wireloom/kernel': minor
---

`Edge.pathOptions` has `points`: where the line goes between its two ends, in flow coordinates. An `EdgePathFn` gets them with the other options. They are for custom path functions, such as the ones of a router or of an edge with waypoints; the built-in types ignore them. The tools for agents take at most 1,000 of them.
