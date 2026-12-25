# WP-424: a layer gets the same edges while the viewport moves a little

Status: done
Requested by: agent-424-lod on 2026-12-24
Blocks: "a pan under 16 ms with 10,000 nodes in view" when `onlyRenderVisibleElements` is on

## Need

With `onlyRenderVisibleElements` the kit offers the layer the edges in view. While thousands are in view, nearly each step of a pan changes that list by a few edges. Then everything behind it runs again for all of them: the search in the index, the look of each edge in `EdgeRenderer`, the question to the layer in `drawn-edges.ts`, whose parts all shift by one, and the scene of the renderer. The SVG has a reason for a tight list, each edge out of view is an element. A canvas has none: it skips what cannot be seen by comparing four numbers.

10,000 nodes and their edges in view, `levelOfDetail` on, two rounds in turns, on 14 of 20 threads at low priority, in milliseconds a step:

| | Pan, canvas | Pan, WebGL | Zoom, canvas |
|---|---|---|---|
| Without the pictures of WP-424 | 80, 84 | 85, 89 | 30, 31 |
| With the pictures | 42, 39 | 44, 44 | 8.5, 8.8 |
| With the pictures and this change | 9.0, 8.9 | 8.7, 7.7 | 9.1, 9.0 |

One thing gets slower: moving a node at that zoom takes 15 to 16 ms instead of 7 to 9. I have not looked into why; whoever takes this should.

## Smallest change that would work

`packages/core/src/lib/edges/edge-renderer.ts`. The layer is offered the edges of an area half as wide and half as high again, and keeps it until the viewport leaves it. The edges in SVG stay exactly the ones in view.

```diff
@@ -1,5 +1,6 @@
-import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
-import { EdgesState, SpatialService, WlEdgeLayer } from '@wireloom/primitives';
+import { Component, ViewEncapsulation, computed, inject, linkedSignal } from '@angular/core';
+import { rectToRendererRect, type Rect } from '@wireloom/kernel';
+import { EdgesState, FlowOptions, SpatialService, ViewportState, WlEdgeLayer } from '@wireloom/primitives';
 import { listsOf, without } from '../nodes/shown-ids';
 import { EdgeSurroundings } from './edge-surroundings';
 import { EdgeWrapper } from './edge-wrapper';
@@ -28,7 +29,8 @@ import { ReconnectHover } from './reconnect-hover';
 export class EdgeRenderer {
   private readonly edges = inject(EdgesState);
   private readonly layer = inject(WlEdgeLayer);
-  private readonly visible = inject(SpatialService).visibleEdgeIds;
+  private readonly spatial = inject(SpatialService);
+  private readonly visible = this.spatial.visibleEdgeIds;
 
   protected readonly markers = this.edges.markers;
 
@@ -40,8 +42,31 @@ export class EdgeRenderer {
   constructor() {
     const around = inject(EdgeSurroundings);
     // Only the path of a type can be drawn by something else than Angular.
+    const culling = inject(FlowOptions).get('onlyRenderVisibleElements');
+    const { size, viewport } = inject(ViewportState);
+    /**
+     * With culling a layer gets the edges of a larger area, the same until the viewport leaves it. A list that is
+     * another one at each step of a pan costs more than edges that nobody sees.
+     */
+    const area = linkedSignal<Rect, Rect>({
+      source: () => {
+        const { x, y, zoom } = viewport();
+        return rectToRendererRect({ x: 0, y: 0, ...size() }, [x, y, zoom]);
+      },
+      computation: ({ x, y, width, height }, previous) => {
+        const last = previous?.value;
+        const isInside =
+          last &&
+          x >= last.x &&
+          y >= last.y &&
+          x + width <= last.x + last.width &&
+          y + height <= last.y + last.height &&
+          last.width <= 3 * width;
+        return isInside ? last : { x: x - width / 4, y: y - height / 4, width: 1.5 * width, height: 1.5 * height };
+      },
+    });
     const plain = computed(() =>
-      this.visible().filter((id) => {
+      (culling() ? this.spatial.edgesIn(area()) : this.visible()).filter((id) => {
         const edge = this.edges.edge(id);
         return edge && !edge.hidden && !around.look(edge.type).view;
       }),
```

Built and measured, and taken back: the kit is not mine. No test is written for it, and the other tests of the kit have not run with it.

## Alternatives considered

- The same in `SpatialService.visibleEdgeIds`: a flow in SVG would render edges that nobody sees, against `onlyRenderVisibleElements` of xyflow.
- The renderer switches `onlyRenderVisibleElements` off while the nodes are pictures: in a graph of 100,000 nodes every edge would be read when the zoom crosses the limit.
- Without `onlyRenderVisibleElements` the list never changes. The guide says when that is the better choice.

## Meanwhile

The numbers of the report are without it.

## Outcome

Accepted for the same agent, which may change `packages/core/src/lib/edges/edge-renderer.ts` for it. Moving a node must not get slower than it is with the pictures alone, so the reason for the 15 ms is to be found first.

Done on 2026-12-25, with another change than the one above.

**Why moving a node took longer.** The profile of 60 moves has 254 ms more in `edgesIn` and 142 ms more in `EdgeRenderer`, together the 6.6 ms a move. The list was asked for again whenever any node moved, beside the edges in view, which are asked for as well. And without a comparison each new list had every edge looked at again.

**What is built.** The edges in view are the ones SVG needs anyway, and a moved node leaves that list as it is. So the layer keeps its list for as long as it has every edge in view, and only then is the larger area searched, 1.25 times as wide and as high as the view. With 1.5 times a drag at 100,000 nodes and a zoom of 0.25 took 6.3 ms instead of 5.9, because each edge in the list costs a little at every change. The search runs apart from the list, or the list would follow each of the edges.

Tests in `edges.spec.ts`, "with a layer and onlyRenderVisibleElements"; the change above fails the one about a node that moves. Without a layer nothing of it runs. Numbers in `plan/reports/WP-424-level-of-detail.md`.
