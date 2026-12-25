# WP-125: an edge is not drawn while one of its nodes is hidden

Status: done
Requested by: agent-125 on 2026-12-23
Blocks: one step of US-125-06, "no edge path while both nodes are hidden", which upstream `measurement-race.spec.ts` checks

## Need

When a measured node becomes hidden, its element goes but its measured handles stay, so its edges are still drawn. Upstream clears `handleBounds` of a hidden node, and the edge path goes. Handles cannot do this: their bounds belong to the nodes state, and the measurer skips a node without an element.

## Smallest change that would work

`packages/primitives/src/lib/state/edges/default-edges-state.ts` (WP-102):

```diff
diff --git a/packages/primitives/src/lib/state/edges/default-edges-state.ts b/packages/primitives/src/lib/state/edges/default-edges-state.ts
index 4bf87b6..52e138c 100644
--- a/packages/primitives/src/lib/state/edges/default-edges-state.ts
+++ b/packages/primitives/src/lib/state/edges/default-edges-state.ts
@@ -399,6 +399,8 @@ export class DefaultEdgesState extends EdgesState {
     if (change) this.transactions().commit({ edgeChanges: [change] });
   }
 
+  private readonly hiddenNodes = new Map<string, Signal<boolean>>();
+
   /** The edge as the application has it. */
   private raw(id: string): Edge | undefined {
     const cell = this.cells.get(id);
@@ -424,12 +426,19 @@ export class DefaultEdgesState extends EdgesState {
   private resolve(edge: Edge): EdgeEndpointsResult {
     const source = this.nodes.geometry(edge.source);
     const target = this.nodes.geometry(edge.target);
-    if (!source || !target) return { endpoints: null };
+    if (!source || !target || this.isHidden(edge.source) || this.isHidden(edge.target)) return { endpoints: null };
     const [from, to] = [this.nodes.handles(edge.source), this.nodes.handles(edge.target)];
     const handles = { ...(from && { source: from }), ...(to && { target: to }) };
     return resolveEdgeEndpoints(edge, source, target, handles, this.connectionMode());
   }
 
+  /** As upstream, an edge is not drawn to a hidden node. Its own signal, so other changes of the node cost nothing. */
+  private isHidden(nodeId: string): boolean {
+    let hidden = this.hiddenNodes.get(nodeId);
+    if (!hidden) this.hiddenNodes.set(nodeId, (hidden = computed(() => this.nodes.node(nodeId)?.hidden === true)));
+    return hidden();
+  }
+
   /** The end of an edge whose node does not exist. */
   private missingNode(edge: Edge): 'source' | 'target' | undefined {
     if (!this.nodes.node(edge.source)) return 'source';
```

Tried and reverted: the specs of `state/` pass (323), and so does the race spec with `await expect.poll(paths).toEqual([])` after the first `toggle()` in `packages/core/src/lib/handle/handle.browser.spec.ts`. That line is left out until this is accepted; a comment marks the place. The map keeps an entry for each node id that ever had an edge read; the owner may want to drop those of removed nodes.

## Alternatives considered

- `NodeEntities.handles` returns nothing for a hidden node: breaks US-101-10, which counts the handles of hidden nodes on request.
- Reading `node(id).hidden` directly in `resolve`: every edge is worked out again when one node moves, and the spec of US-102 fails.
- Do nothing: edges to nowhere stay on the screen when an application hides nodes only.

## Meanwhile

Everything else of US-125-06 is built and tested.

## Outcome

Accepted 2026-12-23, with the flag kept among the facts of the edge instead of a map of node ids, so it goes with the edge. The reports of broken edges skip such an edge too.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/state/edges/default-edges-state.ts`.
