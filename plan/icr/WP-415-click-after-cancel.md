# WP-415: a gesture that is cancelled while the pointer is down is followed by a click

Status: done
Requested by: agent-415 on 2026-12-24
Blocks: nothing

## Need
When a gesture is taken out of the pipeline while it runs, the release of the pointer counts as a click on what is below it. On the pane that clears the selection. Seen in Chromium and Firefox with a control point that is dragged and given up with Escape, where the plugin removed and added its gesture again, as `packages/plugins/lasso/tool.ts` does.

The reason: `finish()` releases the pointer capture, the browser answers with `lostpointercapture` on the flow, and the pipeline calls `arbiter.lose()`. That forgets the press, and with it that a gesture had used it. The `pointerup` finds no press, `endedGesture` stays `false`, and the click passes.

## Smallest change that would work
In `packages/primitives/src/lib/input/arbiter.ts`, in `lose()`:

```diff
     if (tracked.running) this.cancel(tracked.running, pointerId);
+    // The browser still makes a click of the release.
+    this.afterGesture ||= tracked.used;
     this.forget(pointerId);
```

The next press resets it. I have not run this change, because the file is not mine.

## Alternatives considered
A `cancel(name)` on `InputPipeline`, which plugins would use in place of removing their gesture. It is new API and needs the same fix.

## Meanwhile
Nothing waits. The gesture of the editable edges takes its transaction back and keeps the pointer until it comes up. The lasso and the pen still cancel by removing the gesture. I have not checked what a click does there.

## Outcome

Accepted. WP-310 applies it with a failing test first, because the line has not been run and the lasso and the pen cancel in the same way.

Done 2026-12-24 in WP-310 with the proposed line. The tests are in `default-input-pipeline.browser.spec.ts` and, for the lasso and the pen in three browsers, in `e2e/examples/lasso.spec.ts`.
