# WP-304: a drag that moved nothing is still a click

Status: done
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

A press that crosses the threshold and leaves every node where it was tells `nodeDragStart` and `nodeDragStop`, and then nothing. React Flow tells `nodeClick` as well: it prevents the click only when a position changed (`XYDrag`, `end`: `nodePositionsChanged`).

With `snapToGrid` this is common: a hand that shakes by two pixels does not leave the grid point, and the click of the user is lost. With the multi-selection key it does not deselect either.

Scenario: `selection: a drag that moves the node by no step of the grid`; seeds 20, 73, 86, 111 and 214.

## Smallest change that would work

A session says so itself. `packages/primitives/src/lib/types/gestures.ts`:

```diff
 export interface GestureSession {
   ...
   end(sample: PointerSample): void;
+  /** Asked after `end`: whether the gesture changed nothing, so that the press is still a click. */
+  isClick?(): boolean;
```

`packages/primitives/src/lib/input/arbiter.ts`, in `up`:

```diff
-      else
+      else {
         this.finish(running, () => {
           running.session.end(sample);
         });
+        this.afterGesture = !running.session.isClick?.();
+      }
```

`packages/primitives/src/lib/drag/drag.ts`:

```diff
+  /** Whether any step changed a position. */
+  private moved = false;
...
+  isClick(): boolean {
+    return this.begun.nodeId !== null && !this.moved;
+  }
...
   private apply({ state, effects }: Step): void {
     this.state = state;
+    this.moved ||= state.drag?.moved ?? false;
```

`packages/primitives/src/lib/input/default-input-pipeline.ts`, because the capture of the pointer moves the click of the browser to the element of the flow:

```diff
+  /** What a gesture that changed nothing was pressed on. The capture moves its click to the flow. */
+  private stillPress: FlowTarget | null = null;
...
     on('pointerup', (event) => {
       ...
+      const captured = this.arbiter.owns(event.pointerId);
       this.arbiter.up(sample);
+      this.stillPress = captured && !this.arbiter.endedGesture ? press.target : null;
     });
...
     on('click', (event) => {
-      if (take(event)) this.events.report('click', targetOf(event), event);
+      if (take(event)) this.events.report('click', this.stillPress ?? targetOf(event), event);
     });
```

The features hear of the click then. A native `click` listener of the application inside the node does not, because of the capture.

Tried here together with the other requests of WP-304 and taken back: `ng test primitives` passes, and the scenario becomes equal.

## Alternatives considered

- Start the drag only when a node would move: the session would have to look ahead, and `nodeDragStart` would come late.
- Do nothing: `(nodeClick)` is unreliable on a grid.

## Meanwhile

`click-after-a-drag-that-moved-nothing` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

Accepted 2026-12-24. Applied as proposed. Only the drag of a node answers `isClick`: a marquee, a pan and the box around a selection swallow their click as before. Tests: `drag.spec.ts`, is still a click when it moved nothing; `selection.spec.ts`, with the multi-selection key after a drag that moved nothing; `drag.browser.spec.ts` and `selection.browser.spec.ts` for the clicks of the browser.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/types/gestures.ts`.
