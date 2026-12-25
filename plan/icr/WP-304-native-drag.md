# WP-304: the browser drags the selected text and takes the pointer from a gesture

Status: done
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

A marquee, or a double click, can leave a text selection behind that covers the nodes. The next press on such a node, or on the box around the selected nodes, starts a **native** drag and drop: the browser sends `dragstart` and then `pointercancel`, and the pipeline cancels the gesture. The nodes jump back, and nothing tells the user why.

Scenario: `drag: the box around a selection`. React Flow moves the nodes, because d3-drag prevents `dragstart` on the view for as long as a drag runs (`d3-drag`, `nodrag`). Ours moves nothing.

## Smallest change that would work

`packages/primitives/src/lib/input/default-input-pipeline.ts`, beside the other listeners:

```diff
+    on('dragstart', (event) => {
+      // The browser would drag what the last press selected, and take the pointer from the gesture.
+      if ([...this.pressed.keys()].some((id) => this.arbiter.owns(id) || this.arbiter.isPending(id))) {
+        event.preventDefault();
+      }
+    });
     on('pointerleave', (event) => {
```

An element of the application with `draggable="true"` inside a node keeps working where no gesture waits for the pointer, as with `nodrag`.

Tried here together with the other requests of WP-304 and taken back: `ng test primitives` passes, and the scenario becomes equal.

## Alternatives considered

- `user-select: none` on the pane: the kit has it on nodes, and the text of an edge label or of a panel can still be selected. It is also a style, which a headless flow does not have.
- Do nothing: a drag fails now and then, which looks like a random fault.

## Meanwhile

`box-drag-after-marquee` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

Accepted 2026-12-24. Applied as proposed. Test: `drag.browser.spec.ts`, keeps the browser from dragging selected text, and leaves it what is draggable in "nodrag".

Done, checked in the review of WP-310: see `packages/primitives/src/lib/input/default-input-pipeline.ts`.
