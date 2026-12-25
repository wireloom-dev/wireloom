---
'@wireloom/plugins': patch
---

`wlLasso` finds the edges of the chosen nodes in one pass over the edges, which saves about 50 ms of about 410 ms on the release over 5,000 nodes. The selected edges are now in the order of your `edges`.
