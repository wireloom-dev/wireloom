# WP-304: a press on a node that comes up beside it clears the selection

Status: done
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

Press a node near its border, move out of it by less than `nodeDragThreshold`, release. The browser makes a click of it, on the element that contains both places: the pane. Here that is a `(paneClick)`, and **the selection is cleared**. React Flow swallows that click on purpose (`XYDrag`, `end`: `releasedOutside`, "the browser dispatches the click to a common ancestor (e.g. the pane)"). The same happens when the viewport moves away below a pointer that is down, during a transition.

The default threshold is one pixel, so this shows with larger ones, which is what touch-friendly applications set.

Scenario: `selection: a press on a node that ends beside it`; seed 165.

## Smallest change that would work

`packages/primitives/src/lib/input/default-input-pipeline.ts`:

```diff
+  /** Whether the last press was on a node and came up beside it. The browser makes a click on the pane of it. */
+  private leftNode = false;
...
     on('pointerup', (event) => {
-      if (this.arbiter.pressOf(event.pointerId)) this.arbiter.up(pointer('up', event));
+      const press = this.arbiter.pressOf(event.pointerId);
+      if (!press) return;
+      const sample = pointer('up', event);
+      const { owner } = press.target;
+      this.leftNode = owner?.kind === 'node' && sample.target.owner?.id !== owner.id;
+      this.arbiter.up(sample);
     });
...
       (event) => {
         // A click made with the keyboard or by a program has no detail, and follows no drag.
-        if (!this.arbiter.endedGesture || event.detail === 0) return;
+        if (!(this.arbiter.endedGesture || this.leftNode) || event.detail === 0) return;
```

`dispatchPointer`, for a pointer without a browser, does this already: it compares the parts of the press and the release.

Tried here together with the other requests of WP-304 and taken back: `ng test primitives` passes, and the scenario becomes equal.

## Alternatives considered

- Compare the target of the click with the one of the press in `startPaneEvents` only: the selection listens to `paneClick`, so that would do, but a click on the group around a node would still arrive.
- Do nothing: the user loses a selection by a slip of the hand.

## Meanwhile

`press-on-a-node-that-ends-beside-it` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

Accepted 2026-12-24. Applied, but only where a drag of the node could begin, as upstream. Test: `selection.browser.spec.ts`, keeps the selection when a press on a node comes up beside it.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/selection/selection.browser.spec.ts`.
