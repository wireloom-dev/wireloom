# WP-424: an export of the whole diagram brings the nodes back that are pictures

Status: accepted
Requested by: agent-424-lod on 2026-12-24
Blocks: nothing. The guide of the canvas names it until then

## Need

`WlExport` copies the elements of the nodes. With `onlyRenderVisibleElements` it has all of them rendered for as long as it copies. Below the zoom of `levelOfDetail` the nodes have no elements either, so it waits for its whole patience of two seconds, and then reports nodes it has not found.

## Smallest change that would work

`packages/plugins/export/wl-export.ts`, with `nodeFilter` of [WP-424-rendered-nodes](WP-424-rendered-nodes.md):

```diff
   private async renderWhole(): Promise<Unregister> {
-    const { options } = this.runtime;
-    if (untracked(options.get('onlyRenderVisibleElements'))) {
-      this.whole = { users: 0, end: options.connect({ onlyRenderVisibleElements: signal(false) }) };
-    }
+    const { options, spatial } = this.runtime;
+    if (!this.whole) {
+      const filter = untracked(spatial.nodeFilter);
+      spatial.nodeFilter.set((ids) => ids());
+      const end = options.connect({ onlyRenderVisibleElements: signal(false) });
+      this.whole = {
+        users: 0,
+        end: () => {
+          spatial.nodeFilter.set(filter);
+          end();
+        },
+      };
+    }
```

Not built and not tested: the file is not mine. It needs a test with a filter that leaves a node out.

## Alternatives considered

- Zooming in before the export, as the guide says now.
- A second way to draw pictures in the export: more code, and an image with rectangles where a person expects nodes.

## Meanwhile

The guide says that such an export lacks the pictures.

## Outcome

Accepted for the same agent, which may change `packages/plugins/export` for it.
