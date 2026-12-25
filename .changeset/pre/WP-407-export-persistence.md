---
'@wireloom/plugins': minor
---

`@wireloom/plugins/export`: PNG and SVG pictures of the whole diagram or of the visible part, with `wlExport` on the flow and `injectExport()` for your buttons. What a picture cannot show is named in `problems`.

`@wireloom/plugins/persistence`: saves a flow after its changes and restores it, with `wlPersistence` on the flow and `injectPersistence()`. Snapshots have a version and are migrated and checked before anything changes. They go to `localStorage`, IndexedDB or a storage of your own.
