# WP-400: the arbiter tells the diagnostics who asked, who won and why

Status: done
Requested by: agent-400 on 2026-12-24
Blocks: WP-409: the arbitration trace of the developer tools

## Need
`input/` never calls `FlowDiagnostics.log`. The active gesture is public (`InteractionState.active`), the decision is not: which gestures were asked, which rule refused one, who yielded.

## Smallest change that would work
Calls behind `ngDevMode`, with the ids of the rules that `rules.ts` has already. Measured on `main` at dd84edf: `application` 86,252 B with and without it, so nothing in production. The developer tools listen by wrapping `runtime.diagnostics.log`, as `provideWireloomTesting()` wraps the viewport. The patch is made against that commit, so it is after `fix/conformance-faults`; the specs of `input/` pass with it.

```diff
diff --git a/packages/primitives/src/lib/input/arbiter.ts b/packages/primitives/src/lib/input/arbiter.ts
index a011d89..57cc0e9 100644
--- a/packages/primitives/src/lib/input/arbiter.ts
+++ b/packages/primitives/src/lib/input/arbiter.ts
@@ -23,6 +23,8 @@ export interface ArbiterHost {
   released(pointerId: number): void;
 }
 
+declare const ngDevMode: unknown;
+
 interface Candidate {
   readonly gesture: FlowGesture;
   readonly claim: GestureClaim;
@@ -65,6 +67,8 @@ const names = (gesture: FlowGesture, other: FlowGesture): boolean =>
  * - A pointer that comes up before a threshold is a click of the claim with the highest priority.
  */
 export class GestureArbiter {
+  /** Development only: who asked for a press, who got it and why. */
+  declare trace?: (what: string, gesture: string, pointerId: number) => void;
   private readonly tracked = new Map<number, Tracked>();
   private readonly sessions = new Set<Running>();
   private afterGesture = false;
@@ -117,6 +121,7 @@ export class GestureArbiter {
       if (!gesture.recognize || !this.host.admits(gesture, sample)) continue;
       const claim = gesture.recognize(sample, context);
       if (!claim) continue;
+      if (ngDevMode) this.trace?.('claims', gesture.name, sample.pointerId);
       const candidate: Candidate = { gesture, claim };
       if (claim.start && !claim.threshold) {
         if (this.start(tracked, candidate, sample)) return;
@@ -238,8 +243,13 @@ export class GestureArbiter {
         [...running.pointers].some((id) => wanted.has(id)) ||
         !(names(running.gesture, gesture) && names(gesture, running.gesture)),
     );
-    if (inTheWay.some((running) => !running.gesture.yieldsTo?.includes(gesture.name))) return false;
+    if (inTheWay.some((running) => !running.gesture.yieldsTo?.includes(gesture.name))) {
+      if (ngDevMode) this.trace?.('has to wait for the gesture that runs', gesture.name, sample.pointerId);
+      return false;
+    }
+    if (ngDevMode) this.trace?.('starts', gesture.name, sample.pointerId);
     for (const running of inTheWay) {
+      if (ngDevMode) this.trace?.('gives way', running.gesture.name, sample.pointerId);
       this.finish(running, () => {
         if (running.session.yield) running.session.yield();
         else running.session.cancel();
@@ -274,6 +284,7 @@ export class GestureArbiter {
   /** Takes a session out before it hears about it, so nothing it does can reach it again. */
   private finish(running: Running, tell: () => void): void {
     this.sessions.delete(running);
+    if (ngDevMode) this.trace?.('ends', running.gesture.name, Math.min(...running.pointers));
     for (const id of running.pointers) {
       const tracked = this.tracked.get(id);
       if (tracked) tracked.running = null;
diff --git a/packages/primitives/src/lib/input/arbitration-trace.spec.ts b/packages/primitives/src/lib/input/arbitration-trace.spec.ts
new file mode 100644
index 0000000..df2a366
--- /dev/null
+++ b/packages/primitives/src/lib/input/arbitration-trace.spec.ts
@@ -0,0 +1,29 @@
+import { Component } from '@angular/core';
+import { TestBed } from '@angular/core/testing';
+import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
+import { WlFlow } from '@wireloom/primitives';
+import { Arrays, Canvas, row } from '../api/flow-page.test-d';
+
+@Component({
+  imports: [Arrays, Canvas, WlFlow],
+  template: '<div wlFlow appArrays [nodes]="nodes"><app-canvas /></div>',
+})
+class Page {
+  readonly nodes = row().nodes;
+}
+
+it('tells the diagnostics which gesture asked for a press, which one got it and why', async () => {
+  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
+  const flow = FlowHarness.find(TestBed.createComponent(Page));
+  await flow.settle();
+  const log = vi.spyOn(flow.runtime.diagnostics, 'log').mockImplementation(() => undefined);
+  await flow.node('a').drag({ x: 10, y: 0 });
+  const lines = log.mock.calls.filter(([topic]) => topic === 'gesture').map(([, gesture, what]) => [gesture, what]);
+  expect(lines).toContainEqual(['node-drag', 'may ask: a-node-is-dragged']);
+  expect(lines).toContainEqual(['marquee', expect.stringMatching(/^may not ask: /)]);
+  expect(lines.filter(([gesture, what]) => gesture === 'node-drag' && !String(what).startsWith('may'))).toEqual([
+    ['node-drag', 'claims'],
+    ['node-drag', 'starts'],
+    ['node-drag', 'ends'],
+  ]);
+});
diff --git a/packages/primitives/src/lib/input/default-input-pipeline.ts b/packages/primitives/src/lib/input/default-input-pipeline.ts
index 99f018a..70913a7 100644
--- a/packages/primitives/src/lib/input/default-input-pipeline.ts
+++ b/packages/primitives/src/lib/input/default-input-pipeline.ts
@@ -1,7 +1,16 @@
 import { isPlatformBrowser } from '@angular/common';
 import { DestroyRef, PLATFORM_ID, inject, untracked } from '@angular/core';
 import type { XYPosition } from '@wireloom/kernel';
-import { EdgesState, ElementRegistry, FlowClock, InputPipeline, Keymap, NodesState, ViewportState } from '../contracts';
+import {
+  EdgesState,
+  ElementRegistry,
+  FlowClock,
+  FlowDiagnostics,
+  InputPipeline,
+  Keymap,
+  NodesState,
+  ViewportState,
+} from '../contracts';
 import type {
   FlowGesture,
   FlowPart,
@@ -107,6 +116,12 @@ export class DefaultInputPipeline extends InputPipeline {
     const stop = this.ownElements.onRemoved((element, part) => {
       this.partRemoved(element, part);
     });
+    if (ngDevMode) {
+      const diagnostics = inject(FlowDiagnostics);
+      this.arbiter.trace = (what, gesture, pointerId) => {
+        diagnostics.log('gesture', gesture, what, pointerId);
+      };
+    }
     inject(DestroyRef).onDestroy(() => {
       this.detach();
       this.arbiter.loseAll();
@@ -348,15 +363,17 @@ export class DefaultInputPipeline extends InputPipeline {
   private admits(gesture: FlowGesture, input: PointerSample | WheelSample | TargetEvent): boolean {
     if (canvasGestures.has(gesture.name) && !this.isCanvas(input.target)) return false;
     if (!('kind' in input) || input.kind !== 'pointer') return true;
-    return untracked(
-      () =>
-        decidePress(gesture.name, {
-          sample: input,
-          options: this.options(),
-          selectionKey: this.keymap().isActive('selection')(),
-          panKey: this.keymap().isActive('pan')(),
-        }).accept,
-    );
+    return untracked(() => {
+      const rule = decidePress(gesture.name, {
+        sample: input,
+        options: this.options(),
+        selectionKey: this.keymap().isActive('selection')(),
+        panKey: this.keymap().isActive('pan')(),
+      });
+      if (ngDevMode)
+        this.arbiter.trace?.(`${rule.accept ? 'may' : 'may not'} ask: ${rule.id}`, gesture.name, input.pointerId);
+      return rule.accept;
+    });
   }
 
   /** Whether a target is part of the canvas. A panel, the minimap and what the application puts beside the pane are not. */
```


## Alternatives considered
- A gesture of the plugin with the highest priority sees each press and what runs, but not who was refused or why.
- An event on the hub would be public API and would ship.

## Meanwhile
WP-409 can build everything else. Its brief says that the trace waits for this request.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/input/arbiter.ts`.
