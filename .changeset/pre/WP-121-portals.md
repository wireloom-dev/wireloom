---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Portals: `*wlPortal` renders its template in another layer of the flow, on the server too, and `wlPortalOutlet` is where a layer shows it. In the kit, `<wl-edge-label-renderer>`, `<wl-edge-label>` and `<wl-viewport-portal>`. A `@defer` block with a `hydrate` trigger between the flow and a portal is not supported.
