---
'@wireloom/primitives': patch
'@wireloom/core': patch
---

The templates of the kit have no `style` attributes any more, so a page with the Content-Security-Policy `style-src 'self'` works without `style-src-attr 'unsafe-inline'`, unless it uses a plugin that still has some. What they said is in the stylesheets: a flow of the primitives needs the new rules of `primitives.css` for `wlSelectionBox` and `wlNodesSelection`, or its own.
