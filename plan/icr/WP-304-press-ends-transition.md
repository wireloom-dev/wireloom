# WP-304: a press on the pane ends a transition at once

Status: done
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

ADR-0024 says "A gesture ends a transition at once", and in React Flow a press on the pane does (d3-zoom interrupts on `mousedown`). Here the press waits for its threshold first, so the canvas goes on moving below a pointer that holds it, until the pointer moves or comes up. After a double click, or a `fitView` with a duration, somebody who presses to stop the canvas does not stop it.

Scenario: `viewport: a press during the transition of a double click`; seed 223.

## Smallest change that would work

A claim can say what its press does before it is known what becomes of it. `packages/primitives/src/lib/types/gestures.ts`:

```diff
 export interface GestureClaim {
   ...
   readonly adopt?: readonly number[];
+  /** The claim waits for its threshold. For what a press does at once, whatever becomes of it. */
+  pressed?(): void;
```

`packages/primitives/src/lib/input/arbiter.ts`, in `down`:

```diff
       tracked.pending = [...tracked.pending, candidate];
+      claim.pressed?.();
```

`packages/primitives/src/lib/viewport/gestures.ts`, in the claim of `PanePan`, and `pan-zoom.ts`:

```diff
       threshold: { distance: panZoom.threshold() },
+      pressed: () => {
+        panZoom.stopTransition();
+      },
```

```diff
+  /** A press takes hold of the canvas, which stops where it is. */
+  stopTransition(): void {
+    this.viewport.stop();
+  }
```

Tried here together with the other requests of WP-304 and taken back: `ng test primitives` passes, and the scenario becomes equal.

## Alternatives considered

- Stop it in `recognize`: no change of a contract, but `recognize` may not change anything, and the arbiter relies on that.
- Do nothing: it contradicts ADR-0024.

## Meanwhile

`press-during-a-transition` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

Accepted 2026-12-24. Applied as proposed. Test: `pan-zoom.spec.ts`, ends a transition with the press.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/types/gestures.ts`.
