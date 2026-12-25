---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

A mounted flow takes less memory, and nodes that move together, in a drag or an animation, take less time per frame. `WlHandle` has `ngDoCheck` and `ngOnDestroy` instead of `ngOnInit` and `ngOnChanges`.

With `onlyRenderVisibleElements`, a node that a drag only carries along has an element in view only. The node under the pointer keeps its element everywhere.
