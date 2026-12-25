# WP-312: the lasso finds the edges in one pass

Status: done
Requested by: agent-312 on 2026-12-25
Blocks: nothing. `packages/plugins` is not one of the paths of WP-312

## Need

US-412-01 wants the selection of a lasso over 5,000 nodes within one frame after the release. In a production build the handler of the release takes about 410 ms for all 5,000 nodes and their edges (seven pages, 394 to 799 ms). In a profile of it, about 100 ms belong to the lasso itself, and half of that is `edges.connections()`: it makes a signal for each node, only to be read once. Another 20 ms are `entry.value`, which makes an `InternalNode`.

## Smallest change that would work

One pass over the edges, and the nodes from the state:

```diff
diff --git a/packages/plugins/lasso/lasso-gesture.ts b/packages/plugins/lasso/lasso-gesture.ts
index 3f11574..e2800f5 100644
--- a/packages/plugins/lasso/lasso-gesture.ts
+++ b/packages/plugins/lasso/lasso-gesture.ts
@@ -20,7 +20,7 @@ export function injectLassoGestures(): Readonly<Record<LassoMode, FlowGesture>>
   const runtime = injectFlowRuntime();
   const preview = injectPreview();
   const destroyRef = inject(DestroyRef);
-  const { events, keymap, options, selection, spatial, edges, transactions } = runtime;
+  const { events, keymap, nodes: states, options, selection, spatial, edges, transactions } = runtime;
   const selectionKey = keymap.isActive('selection');
   const panKey = keymap.isActive('pan');
   const multiKey = keymap.isActive('multi-selection');
@@ -45,13 +45,18 @@ export function injectLassoGestures(): Readonly<Record<LassoMode, FlowGesture>>
     const partially = options.get('selectionMode')() === SelectionMode.Partial;
     const nodes = spatial.nodeIndex
       .search(boundsOf(polygon), true)
-      // The box first: an entry makes its `value` when it is read, which costs more than the geometry. Nodes
-      // that were never rendered or are dragged are in every answer of the index, as upstream.
-      .filter((entry) => isInLasso(entry.rect, polygon, partially))
-      .filter(({ value }) => !value.hidden && value.selectable !== false)
-      .map(({ id }) => id);
-    const attached = new Set(nodes.flatMap((nodeId) => [...edges.connections({ nodeId })].map((c) => c.edgeId)));
-    const found = { nodes, edges: [...attached].filter((id) => edges.edge(id)?.selectable !== false) };
+      // Nodes that were never rendered or are dragged are in every answer of the index, as upstream.
+      .filter(({ rect }) => isInLasso(rect, polygon, partially))
+      .map(({ id }) => id)
+      // From the state, because an entry makes its `value` when it is read.
+      .filter((id) => {
+        const node = states.node(id);
+        return node && !node.hidden && node.selectable !== false;
+      });
+    // One pass over the edges. Asking for the connections of each node makes a signal for each.
+    const inside = new Set(nodes);
+    const attached = edges.list().filter(({ source, target }) => inside.has(source) || inside.has(target));
+    const found = { nodes, edges: attached.map(({ id }) => id).filter((id) => edges.edge(id)?.selectable !== false) };
     transactions.transact(
       () => {
         if (add) selection.select(found);
```

The handler then takes about 360 ms (four pages, 348 to 364 ms, old and new in turns). With six nodes in the lasso there is no difference. The 48 specs of the lasso pass with it (46 in jsdom, 2 in Chromium). The selected edges are then in the order of the list, and not in the order of the nodes.

**This does not meet the criterion.** The rest is the transaction and the render of 5,000 nodes and their edges (about 230 ms), and the focus of the selection box (about 90 ms), for which the browser has to work out the styles and the layout at once. The marquee has less to do on release, 42 to 47 ms, because it has selected on the way.

## Alternatives considered

- Selecting while the line is drawn, as the marquee does: the work is spread over the drag. That changes what the story says ("selected when the pointer is released"), so it is a decision and not a fix.
