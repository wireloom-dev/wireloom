# WP-400: a renderer gets the edges of the scene

Status: done
Requested by: agent-400 on 2026-12-24
Blocks: WP-421 and WP-422: markers, labels, colours, animated state

## Need
An `EdgeLayer` is asked `draws(edge)` for each edge, but its renderer gets only `curves`, `first`, `flags` and `interaction`. It cannot tell which edge is at a position of the scene, so it cannot draw a marker, a label, a colour or a dash.

## Smallest change that would work
`edges: Edge[]` in `EdgeScene`, by position, replaced in place before `update()`. With this patch `application` grows by 14 B (86,252 to 86,266 on `main` at dd84edf). `git apply` it after `perf/first-render` has landed; the specs of `edge/` pass with it.

```diff
diff --git a/packages/primitives/src/lib/contracts/edge-layer.ts b/packages/primitives/src/lib/contracts/edge-layer.ts
index e495930..1fb8d36 100644
--- a/packages/primitives/src/lib/contracts/edge-layer.ts
+++ b/packages/primitives/src/lib/contracts/edge-layer.ts
@@ -10,6 +10,8 @@ export const edgeFlags = {
 
 /** The geometry of many edges in flat arrays, so it can go to a GPU, a worker or WebAssembly as it is. */
 export interface EdgeScene {
+  /** The edges, for what is not geometry: marker, label, style and class. */
+  readonly edges: Edge[];
   /** Cubic curves, eight numbers each: start, two control points, end, in flow coordinates. */
   readonly curves: Float32Array;
   /** Where the curves of edge `i` start: they are `first[i]` to `first[i + 1]`. One entry more than edges. */
diff --git a/packages/primitives/src/lib/edge/edge-scene.ts b/packages/primitives/src/lib/edge/edge-scene.ts
index 71db9d8..8b3d83c 100644
--- a/packages/primitives/src/lib/edge/edge-scene.ts
+++ b/packages/primitives/src/lib/edge/edge-scene.ts
@@ -56,6 +56,7 @@ export class EdgeSceneWriter {
     let curves = 0;
     for (const [index, edge] of this.drawn.entries()) first[index + 1] = curves += edge.curves.length / 8;
     const scene: EdgeScene = {
+      edges: this.drawn.map(({ edge }) => edge),
       curves: new Float32Array(curves * 8),
       first,
       flags: new Uint8Array(length),
@@ -72,5 +73,6 @@ export class EdgeSceneWriter {
     scene.curves.set(curves, (scene.first[index] ?? 0) * 8);
     scene.flags[index] = (edge.selected ? edgeFlags.selected : 0) | (edge.hidden || !endpoints ? edgeFlags.hidden : 0);
     scene.interaction[index] = interaction;
+    scene.edges[index] = edge;
   }
 }
diff --git a/packages/primitives/src/lib/edge/wl-edge-layer.spec.ts b/packages/primitives/src/lib/edge/wl-edge-layer.spec.ts
index 72f47a4..a7fc616 100644
--- a/packages/primitives/src/lib/edge/wl-edge-layer.spec.ts
+++ b/packages/primitives/src/lib/edge/wl-edge-layer.spec.ts
@@ -145,6 +145,9 @@ describe('wlEdgeLayer with a renderer', () => {
     await fixture.whenStable();
     expect(layer.log).toEqual(['update 0', 'draw']);
     expect(layer.scene?.flags[0]).toBe(0);
+    // The edge as it is now, for its marker, its label and its style.
+    expect(layer.scene?.edges.map((edge) => edge === state.edges.edge(edge.id))).toEqual([true, true]);
+    expect(layer.scene?.edges[0]?.selected).toBe(false);
     layer.log.length = 0;
     state.edges.addEdges({ id: 'ca', source: 'c', target: 'a' });
     await fixture.whenStable();
```


## Alternatives considered
- **`ids: string[]` and `EdgesState.edge(id)`**: 9 B, measured before that merge, when `edges` cost 16 B. Per frame there is no difference while panning, because only `draw()` runs then; while dragging it is one map lookup and one signal read for each changed edge, which is nothing beside the drawing. What it costs is access: `create(canvas)` gets no flow, and a layer from `provideCanvasEdgeLayer()` in the providers of an application is one instance for all flows, so its renderer has no `EdgesState` to ask. It would need a second change (the injector as an argument of `create`), which eats the difference. So I recommend `edges`.
- **Counting the calls of `draws()`** costs nothing and was rejected: `draws()` runs inside a `computed`, also when nothing is drawn afterwards, and one layer serves several flows. The list and the scene get out of step.

## Meanwhile
WP-421 has no need to wait to be claimed: geometry, flags and the whole of the hybrid mode work without it. Markers come first in its brief, so apply this before it starts if you can.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/contracts/edge-layer.ts`.
