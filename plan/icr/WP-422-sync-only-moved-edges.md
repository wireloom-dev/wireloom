# WP-422: a dragged node writes only its own edges into the scene

Status: done
Requested by: agent-422 on 2026-12-24
Blocks: US-422-01, "a graph with a hundred thousand edges stays interactive". Panning is not affected, dragging is

## Need
When a node moves, `WlEdgeLayer.render()` makes an object for every edge and asks the store for the end points of every edge, and `EdgeSceneWriter.sync()` compares all of them. For a node with 20 edges in a graph of 100,000 that is 157 ms for each step, and it is the same with a layer that draws nothing. In a profile 99 % of the script of a drag is in this one function. It costs 1.5 ms per 1,000 edges, so a drag is over the 16.7 ms of a frame from about 10,000 edges on, with every layer but SVG. SVG does not have this, because the `FlowWriter` asks only for what has changed.

Selecting everything has a smaller part of the same: `sync()` works out the curves of an edge again when the edge is another object, also when only `selected` differs. It prints a path and parses it for each of them, which is about 28 % of the script.

## Smallest change that would work
Measured on a quiet machine, 400 nodes, one of them with 20 edges, milliseconds from step to step (median / 95th percentile). The second column also has the change of `WP-421-first-render.md`, which does nothing for a drag:

| Edges | Layer | Now | With the change |
|---|---|---|---|
| 20,000 | canvas | 39.7 / 42.5 | 9.3 / 10.7 |
| 20,000 | WebGL | 32.0 / 37.2 | 3.1 / 9.2 |
| 100,000 | canvas | 192.1 / 196.4 | 33.0 / 39.6 |
| 100,000 | WebGL | 156.7 / 168.3 | 2.9 / 3.8 |

The version I measured, in `packages/primitives/src/lib/edge/` only and without a new contract. It is a proof and not finished: it goes through all nodes to find the ones that moved, and has no tests.

```diff
diff --git a/packages/primitives/src/lib/edge/edge-scene.ts b/packages/primitives/src/lib/edge/edge-scene.ts
index 8b3d83c..66502f0 100644
--- a/packages/primitives/src/lib/edge/edge-scene.ts
+++ b/packages/primitives/src/lib/edge/edge-scene.ts
@@ -50,6 +50,28 @@ export class EdgeSceneWriter {
     }
   }
 
+  /** Writes some edges that start or end somewhere else now. Returns false when that takes a new scene. */
+  move(moved: ReadonlyMap<number, EdgeEndpoints | undefined>): boolean {
+    const { scene } = this;
+    const drawn = [...this.drawn];
+    const changed: number[] = [];
+    for (const [index, endpoints] of moved) {
+      const known = drawn[index];
+      if (!known || !scene) return false;
+      if (known.endpoints === endpoints) continue;
+      const curves = endpoints ? this.curvesOf(known.edge, endpoints) : [];
+      if (curves.length !== known.curves.length) return false;
+      drawn[index] = { ...known, endpoints, curves };
+      changed.push(index);
+    }
+    this.drawn = drawn;
+    if (!scene) return false;
+    changed.sort((a, b) => a - b);
+    for (const index of changed) this.write(scene, index);
+    if (changed.length > 0) this.renderer.update(changed);
+    return true;
+  }
+
   private build(): EdgeScene {
     const { length } = this.drawn;
     const first = new Uint32Array(length + 1);
diff --git a/packages/primitives/src/lib/edge/wl-edge-layer.ts b/packages/primitives/src/lib/edge/wl-edge-layer.ts
index 6879ec4..fed7ac9 100644
--- a/packages/primitives/src/lib/edge/wl-edge-layer.ts
+++ b/packages/primitives/src/lib/edge/wl-edge-layer.ts
@@ -11,7 +11,7 @@ import {
   type Signal,
 } from '@angular/core';
 import { defaults, getPathCurves, type Edge, type EdgeEndpoints } from '@wireloom/kernel';
-import { EdgeLayer, EdgesState, FlowDiagnostics, ViewportState, type EdgeRenderer } from '../contracts';
+import { EdgeLayer, EdgesState, FlowDiagnostics, NodesState, ViewportState, type EdgeRenderer } from '../contracts';
 import { shallowEqual } from '../utils/shallow-equal';
 import { EdgeCanvas } from './edge-canvas';
 import { edgePathOf, injectEdgePaths } from './edge-paths';
@@ -27,6 +27,9 @@ interface Drawing {
   readonly end: () => void;
   /** What the scene was made of. Moving the viewport changes nothing in it. */
   synced?: { readonly edges: readonly Edge[]; readonly epoch: number };
+  /** Where each edge is in the scene, and what the nodes were when it was written. */
+  places?: ReadonlyMap<string, number>;
+  marks?: ReadonlyMap<string, readonly unknown[]>;
 }
 
 /**
@@ -51,6 +54,7 @@ export class WlEdgeLayer {
   private readonly layer = inject(EdgeLayer);
   private readonly edges = inject(EdgesState);
   private readonly viewport = inject(ViewportState);
+  private readonly nodes = inject(NodesState);
   private readonly diagnostics = inject(FlowDiagnostics);
   private readonly window = inject(DOCUMENT).defaultView;
   private readonly paths = injectEdgePaths();
@@ -114,7 +118,9 @@ export class WlEdgeLayer {
         if (edges.length > 0 && !this.drawing()) this.start();
         const drawing = this.drawing();
         if (!drawing) return;
-        if (drawing.synced?.edges !== edges || drawing.synced.epoch !== epoch) {
+        if (drawing.synced?.edges === edges && drawing.synced.epoch !== epoch && this.move(drawing)) {
+          drawing.synced = { edges, epoch };
+        } else if (drawing.synced?.edges !== edges || drawing.synced.epoch !== epoch) {
           drawing.scene.sync(
             edges.map((edge) => ({
               edge,
@@ -123,6 +129,8 @@ export class WlEdgeLayer {
             })),
           );
           drawing.synced = { edges, epoch };
+          drawing.places = new Map(edges.map(({ id }, index) => [id, index]));
+          drawing.marks = this.marks();
         }
         drawing.draw();
       } catch (error) {
@@ -133,6 +141,28 @@ export class WlEdgeLayer {
     });
   }
 
+  private marks(): ReadonlyMap<string, readonly unknown[]> {
+    return new Map(this.nodes.ids().map((id) => [id, [this.nodes.geometry(id), this.nodes.handles(id)]]));
+  }
+
+  /** Writes only the edges at nodes that have changed. */
+  private move(drawing: Drawing): boolean {
+    const { marks: before, places } = drawing;
+    const now = this.marks();
+    if (!before || !places) return false;
+    const moved = new Map<number, EdgeEndpoints | undefined>();
+    for (const [nodeId, [geometry, handles]] of now) {
+      const known = before.get(nodeId);
+      if (known && known[0] === geometry && known[1] === handles) continue;
+      for (const { edgeId } of this.edges.connections({ nodeId })) {
+        const place = places.get(edgeId);
+        if (place !== undefined) moved.set(place, this.edges.endpoints(edgeId));
+      }
+    }
+    drawing.marks = now;
+    return drawing.scene.move(moved);
+  }
+
   private start(): void {
     const canvas = this.container.createComponent(EdgeCanvas);
     let renderer: EdgeRenderer | null = null;
```

Better, because it does not go through the nodes either: a third `ChangeLog` in `DefaultEdgesState` beside the ones of `takeChangedIds` and `takeWrites`, for the layer. That is a change of the contract `EdgesState`, so it is yours to choose.

For the selection: in `sync()` keep `known.curves` when the end points, `type` and `pathOptions` are the same.

## Alternatives considered
- In the renderer: it cannot avoid work that is done before it is called.
- Nothing: WebGL then makes only pan and zoom faster.

## Meanwhile
Nothing waits for it in stage 1. The change is not in the branch.

## Outcome

Accepted, and done before the WebGL layer, on the branch `perf/edge-scene` together with `WP-421-first-render.md`. The change log for the layer may be added to the contract `EdgesState`. The size limits of D14 stay.

Done there. `takeChangedIds()` of both states takes the reader, `'spatial'` or `'layer'`, and each has a log of its own, so the layer goes through neither the nodes nor the edges. Curves are kept while end points, `type` and `pathOptions` are the same. A drag at 100,000 edges takes 18.7 ms with the canvas and 2.9 with the prototype, instead of 201 and 161. All numbers: "After the measurement of WP-422" in ADR-0023.
