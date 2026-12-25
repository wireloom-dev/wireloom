# WP-170: the fake viewport of `flow/wl-flow.spec.ts` needs `initialized`

Status: done
Requested by: agent-170 on 2026-12-24
Blocks: nothing; the tests pass

## Need

`(init)` reads `ViewportState.initialized` after the render. The fake in this spec does not have it and throws "The fake of ViewportState has no "initialized"" in the effect. The three tests do not notice, so the error is swallowed; a change of when it is reported would turn them red.

## Smallest change that would work

```diff
diff --git a/packages/primitives/src/lib/flow/wl-flow.spec.ts b/packages/primitives/src/lib/flow/wl-flow.spec.ts
index 674c96d..f49ed25 100644
--- a/packages/primitives/src/lib/flow/wl-flow.spec.ts
+++ b/packages/primitives/src/lib/flow/wl-flow.spec.ts
@@ -48,2 +48,3 @@ const fakes = {
     provideFake(ViewportState, {
+      initialized: signal(false),
       connect: (value) => {
```

## Alternatives considered

Nothing: a hidden error in a green spec.

## Meanwhile

Nothing waits.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/flow/wl-flow.spec.ts`.
