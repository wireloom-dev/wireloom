---
'@wireloom/primitives': patch
---

On a server-rendered page with content in a toolbar, an edge label or a viewport portal, a click made while the HTML is still arriving is no longer lost. The script of Angular that records events runs in front of the application again, in a hidden element of its own.
