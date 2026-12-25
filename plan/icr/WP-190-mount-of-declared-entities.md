# WP-190: a declared node or edge that comes may not cost a look at all the others

Status: done
Requested by: agent-190 on 2026-12-24
Blocks: US-190-10 for flows with thousands of declared entities. Everything is correct without it, only slow.

## Need

The states were tested with a handful of declared entities. With 5,000 that come in one pass, two places go through all of them once per entity:

- `NodeEntities.arrive` writes the signal `arrivals` for each node. In the first render everything waits for an unknown id, so each write goes through all waiting consumers, although they are dirty since the first one.
- `DefaultEdgesState.attach` asks whether the id is taken. The answer is computed from all declared edges, and is out of date after each one that comes. The function that ends a source does the same.

5,000 nodes and 4,999 edges, headless, Chromium, development build, on a shared machine, two runs each, before the last rebase:

| | mount, ms | destroy, ms |
|---|---|---|
| the same nodes from an array, no edges | 960, 855 | 72, 60 |
| declared nodes, now | 2949, 1715 | 82, 66 |
| declared nodes, with the change | 1081, 1078 | 120, 98 |
| declared nodes and edges, now | 4201, 11044 | 7685, 15814 |
| declared nodes and edges, with the change | 1436, 1871 | 421, 469 |

## Smallest change that would work

```diff
diff --git a/packages/primitives/src/lib/state/edges/default-edges-state.ts b/packages/primitives/src/lib/state/edges/default-edges-state.ts
index f3ca4ee..c1d7785 100644
--- a/packages/primitives/src/lib/state/edges/default-edges-state.ts
+++ b/packages/primitives/src/lib/state/edges/default-edges-state.ts
@@ -307,11 +307,12 @@ export class DefaultEdgesState extends EdgesState {
 
   override attach(source: EntitySource<Edge>): Unregister {
     const { id } = untracked(source.read);
-    if (untracked(() => this.raw(id))) this.problems.suspect(id);
+    // Not whether the id is taken: that would go through all declared edges, for each one that comes.
+    this.problems.suspect(id);
     const detach = this.declared.attach(source);
     return () => {
       detach();
-      if (!untracked(() => this.raw(id))) this.facts.delete(id);
+      this.facts.delete(id);
     };
   }
 
diff --git a/packages/primitives/src/lib/state/nodes/node-entities.ts b/packages/primitives/src/lib/state/nodes/node-entities.ts
index 30db036..4db25e0 100644
--- a/packages/primitives/src/lib/state/nodes/node-entities.ts
+++ b/packages/primitives/src/lib/state/nodes/node-entities.ts
@@ -98,6 +98,8 @@ export class NodeEntities {
   private readonly slots = new Map<string, NodeSlot>();
   /** Counts the ids that came. Only a read of an unknown id follows it. */
   private readonly arrivals = signal(0);
+  /** Whether somebody has asked for an unknown id since the last arrival was told. */
+  private awaited = false;
   /** Counts the writes to nodes of the array. */
   private readonly version = signal(0);
   /** Counts what changes a geometry. */
@@ -183,7 +185,7 @@ export class NodeEntities {
   private readonly directiveIssues = computed((): readonly GraphIssue[] => {
     const ids = this.directiveIds().filter((id) => this.placeOf(id).parentId);
     if (ids.length === 0) return NOTHING;
-    this.arrivals();
+    this.await();
     this.hierarchy();
     return untracked(() => this.parentIssues(ids));
   });
@@ -520,7 +522,7 @@ export class NodeEntities {
   /** The slot of an id. A reader of an unknown one hears when it comes. */
   private follow(id: string): NodeSlot | undefined {
     const slot = this.slots.get(id);
-    if (!slot) this.arrivals();
+    if (!slot) this.await();
     return slot;
   }
 
@@ -699,10 +701,17 @@ export class NodeEntities {
 
   private arrive(slot: NodeSlot): NodeSlot {
     this.slots.set(slot.id, slot);
-    this.arrivals.update(increment);
+    // Told once to all who wait, however many nodes come together: each signal write goes through all of them.
+    if (this.awaited) this.arrivals.update(increment);
+    this.awaited = false;
     return slot;
   }
 
+  private await(): void {
+    this.awaited = true;
+    this.arrivals();
+  }
+
   /** Empties a slot, or hands it to the directive that has waited for it. */
   private vacate(slot: NodeSlot): void {
     const [waiting] = this.claims.get(slot.id) ?? [];
```

Tried on this branch: all specs of `state/`, `edge/` and `declarative/` pass (379 tests), and then reverted.

What changes: every declared edge is looked at once in the next frame, so a broken one is reported also when no template draws it. The facts of an edge that goes are always forgotten; readers that have them keep working, because they read by id.

## Alternatives considered

- Do nothing: correct, and unusable from a few thousand declared edges on.
- Only in `declarative/`: done as far as it goes. The source collects what comes in a pass and attaches it together; attached one by one, 5,000 nodes took 10.7 s.
- A function that attaches many sources at once: a change of two contracts, for the same result.

## Meanwhile

Nothing waits.

## Outcome

Accepted 2026-12-24 as proposed. Applied on the branch of WP-190, with two tests that count: `directive-source.spec.ts` › a hundred nodes that come together are told once to those who wait for an id, and `declared-edges.spec.ts` › an edge that comes or goes does not look at the ones that are there. Both fail without the change.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/state/edges/declared-edges.spec.ts`.
