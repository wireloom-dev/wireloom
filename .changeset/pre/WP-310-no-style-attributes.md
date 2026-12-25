---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

The templates of the kit have no `style` attributes, so a page with the Content-Security-Policy `style-src 'self'` works without `style-src-attr 'unsafe-inline'`, unless it uses a plugin that still has some. A flow of the primitives takes the rules for `wlSelectionBox` and `wlNodesSelection` from `primitives.css`, or brings its own.
