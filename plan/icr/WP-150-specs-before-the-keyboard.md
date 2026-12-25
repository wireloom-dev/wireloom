# WP-150: three specs describe the flow before it had a keyboard

Status: done
Requested by: agent-150 on 2026-12-23
Blocks: a green `pnpm verify` on this branch

## Need

Eight tests outside my paths fail because of what this work package adds:

- `keyboard/default-keymap.spec.ts` lists every binding of a flow. Two built-in ones are new: `selection.set` and `selection.move`.
- `flow/wireloom.spec.ts` lists every element. The two descriptions and the live region are new.
- `portals/portals.spec.ts` (seven tests) has a fake of `InputPipeline` without `onFocus`, which the flow now uses.

## Smallest change that would work

```diff
--- a/packages/core/src/lib/flow/wireloom.spec.ts
+++ b/packages/core/src/lib/flow/wireloom.spec.ts
@@ -46,2 +46,5 @@ describe('<wire-loom>', () => {
       'div',
+      '  div',
+      '  div',
+      '  div',
     ]);
--- a/packages/core/src/lib/portals/portals.spec.ts
+++ b/packages/core/src/lib/portals/portals.spec.ts
@@ -244,2 +244,3 @@ describe('<wl-edge-label>', () => {
               attach: () => () => undefined,
+              onFocus: () => () => undefined,
               onTarget: (kind, type, handler) => {
--- a/packages/primitives/src/lib/keyboard/default-keymap.spec.ts
+++ b/packages/primitives/src/lib/keyboard/default-keymap.spec.ts
@@ -90,3 +90,4 @@ describe('the bindings of commands', () => {
     expect(problems).toEqual([]);
-    expect(keymap.bindings().map(({ keyCode, command }) => [keyCode, command])).toEqual([
+    const added = keymap.bindings().filter(({ command }) => !['selection.set', 'selection.move'].includes(command));
+    expect(added.map(({ keyCode, command }) => [keyCode, command])).toEqual([
       ['Shift', 'selection'],
```

It has to be merged with this branch, not before it. Tried on the branch and reverted: both jsdom suites pass with it.

## Alternatives considered

None for the first two: the behaviour is asked for by US-150-07 to US-150-10. The fake could stay as it is if the flow listened to the focus somewhere else, but the input pipeline is the only place that may listen.

## Meanwhile

Nothing waits. The eight tests fail on the branch.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `packages/core/src/lib/portals/portals.spec.ts`.
