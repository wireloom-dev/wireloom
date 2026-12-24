# WP-304: `selectionChange` in the order of the arrays

Status: open
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

`(selectionChange)`, `(selectionContextMenu)` and `(selectionClick)` name the selected nodes and edges in the order they were selected in. React Flow filters its arrays, so there it is always the order of the flow (`SelectionListener`, `NodesSelection`). Code that takes the first one, or compares two lists, gets another result.

Scenarios: `marquee: backwards and smaller again`, and three generated ones.

## Smallest change that would work

`packages/primitives/src/lib/selection/start-selection.ts`:

```diff
   const selected = (): FlowSelection =>
-    untracked(() => ({
-      nodes: nodes.selectedIds().flatMap((id) => nodes.node(id) ?? []),
-      edges: edges.selectedIds().flatMap((id) => edges.edge(id) ?? []),
-    }));
+    untracked(() => {
+      const [nodeIds, edgeIds] = [new Set(nodes.selectedIds()), new Set(edges.selectedIds())];
+      return {
+        nodes: nodes.ids().flatMap((id) => (nodeIds.has(id) ? (nodes.node(id) ?? []) : [])),
+        edges: edges.ids().flatMap((id) => (edgeIds.has(id) ? (edges.edge(id) ?? []) : [])),
+      };
+    });
```

Tried here together with the other requests of WP-304 and taken back: `ng test primitives` passes, and the scenario becomes equal.

## Alternatives considered

- Let `selectedIds()` keep that order: every selection would sort, also where nobody reads the order.
- Do nothing, and record a deviation. The cost here is one pass over the ids when a selection changes, so I see no reason for it.

## Meanwhile

`selection-order` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

