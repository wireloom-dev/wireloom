# WP-140: a click selects before `(nodeClick)` and `(edgeClick)` tell of it

Status: done
Requested by: agent-140 on 2026-12-23
Blocks: nothing

## Need

React Flow selects in its click handler and then calls `onNodeClick` (`NodeWrapper`, `EdgeWrapper`). Handlers of the pipeline run in the order in which the features start, and `provideNodeEvents()` and `provideEdgeLayer()` come before `provideSelection()`. So a handler of `(nodeClick)` still finds the old selection, and its payload is the node without `selected`.

The pane is the other way round, here and upstream: `(paneClick)` first, then everything is deselected. That does not depend on this order.

## Smallest change that would work

Tried on this branch, with all tests of both packages green. Not committed, because the file is shared.

```diff
diff --git a/packages/primitives/src/lib/scope/feature-providers.ts b/packages/primitives/src/lib/scope/feature-providers.ts
index e0af6b6..f5f0b0c 100644
--- a/packages/primitives/src/lib/scope/feature-providers.ts
+++ b/packages/primitives/src/lib/scope/feature-providers.ts
@@ -53,6 +53,8 @@ export function provideFeatures(): Provider[] {
     provideCommands(),
     provideKeyboard(),
     provideViewportGestures(),
+    // Before the outputs of nodes and edges: a click selects, and then it is told, as upstream.
+    provideSelection(),
     provideNodeEvents(),
     providePaneEvents(),
     provideEdgeLayer(),
@@ -61,7 +63,6 @@ export function provideFeatures(): Provider[] {
     provideDrag(),
     provideConnection(),
     provideReconnect(),
-    provideSelection(),
     provideResize(),
     provideDeletion(),
     provideA11y(),
```

## Alternatives considered

- Selecting in the features of nodes and edges: a feature may not import another one.

## Meanwhile

`(nodeClick)` and `(edgeClick)` come before the selection changes.

## Outcome

Accepted 2026-12-23, as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/scope/feature-providers.ts`.
