# WP-421: move the viewport without writing the edge scene again

Status: done
Requested by: agent-421 on 2026-12-24
Blocks: nothing, nice to have. It decides from which size a canvas wins while panning.

## Need
`WlEdgeLayer.render()` runs for every change of the viewport, and each time it builds an object for every edge, asks for its endpoints and has `EdgeSceneWriter.sync()` compare all of them. A pan or a zoom changes none of that. With 4,899 edges on the canvas (median of 29 steps, Chromium, development build) one step costs 6.4 ms of script, and 0.4 ms of that is the drawing itself. With the change below a step costs 1.0 ms.

## Smallest change that would work
`packages/primitives/src/lib/edge/wl-edge-layer.ts`. The specs of WP-421 pass with it. The specs of the primitives were not run with it.

```diff
@@ -25,6 +25,8 @@ interface Drawing {
   readonly scene: EdgeSceneWriter;
   readonly draw: () => void;
   readonly end: () => void;
+  /** The edges and their geometry as the scene has them. */
+  synced?: { readonly edges: readonly Edge[]; readonly epoch: number };
 }
 
 /**
@@ -105,20 +107,23 @@ export class WlEdgeLayer {
     const edges = this.wanted();
     const { width } = this.viewport.size();
     this.viewport.viewport();
-    this.edges.geometryEpoch();
+    const epoch = this.edges.geometryEpoch();
     if (width === 0) return;
     untracked(() => {
       try {
         if (edges.length > 0 && !this.drawing()) this.start();
         const drawing = this.drawing();
         if (!drawing) return;
-        drawing.scene.sync(
-          edges.map((edge) => ({
-            edge,
-            endpoints: this.edges.endpoints(edge.id),
-            interaction: edge.interactionWidth ?? defaults.edgeInteractionWidth,
-          })),
-        );
+        if (drawing.synced?.edges !== edges || drawing.synced.epoch !== epoch) {
+          drawing.scene.sync(
+            edges.map((edge) => ({
+              edge,
+              endpoints: this.edges.endpoints(edge.id),
+              interaction: edge.interactionWidth ?? defaults.edgeInteractionWidth,
+            })),
+          );
+          drawing.synced = { edges, epoch };
+        }
         drawing.draw();
       } catch (error) {
         this.giveUp();
```

## Alternatives considered
- In the renderer: it cannot avoid work that is done before it is called.
- Nothing: every edge layer pays about 1.2 ms per 1,000 edges and frame.

## Meanwhile
The layer works without it. The numbers in the report are without it.

## Outcome

Accepted and applied as proposed, with a test that a pan asks no edge for its place. The numbers of the report are from before it; WP-422 measures again.
