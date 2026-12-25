# WP-103: three specs expect a flow without gestures and commands

Status: done
Requested by: agent-103 on 2026-12-23
Blocks: the gate `tests and coverage` of this branch

## Need

This package registers the first gestures of the library and the commands `viewport.*`. Twelve tests of WP-104 and WP-107 count on there being none:

- `input/gestures.spec.ts` (4) and `input/default-input-pipeline.spec.ts` (6): `pane-pan`, `wheel-zoom` and the others take part beside the gesture of the test.
- `state/commands/default-flow-commands.spec.ts` (2): the exact list of commands.

Nothing is wrong with what they test. Every package that registers a gesture or a command (WP-111, 130, 131, 140, 150) would meet the same.

## Smallest change that would work

Tried on this branch: with it all 784 unit tests of the primitives pass. It is not committed, because the files are not of this package. It removes every name of `gesturePriorities`, so it holds for the gestures to come.

```diff
--- a/packages/primitives/src/lib/input/default-input-pipeline.spec.ts
+++ b/packages/primitives/src/lib/input/default-input-pipeline.spec.ts
@@ -15,8 +15,17 @@ import {
   renderOnServer,
   testNode,
 } from '../testing-internal';
-import { FLOW_OVERRIDES } from '../tokens';
-import type { FlowGesture, GestureClaim, InteractionBoundary, KeySample, PointerSample, WheelSample } from '../types';
+import { FLOW_GESTURES, FLOW_OVERRIDES } from '../tokens';
+import {
+  gesturePriorities,
+  type FlowGesture,
+  type GestureClaim,
+  type InteractionBoundary,
+  type KeySample,
+  type PointerSample,
+  type WheelSample,
+} from '../types';
+import { provideBuiltIn } from '../utils/extensions';
 import { WlNoDrag, WlNoKey, WlNoPan, WlNoWheel, injectInteraction } from './index';
 
 @Component({
@@ -60,6 +69,8 @@ function setup(gesture = Any) {
   TestBed.configureTestingModule({ providers: provideWireloom(withGestures(gesture)) });
   const clock = new FakeClock();
   const injector = createFlowInjector(
+    // The gestures of the library go, so that the one of a test is alone.
+    ...Object.keys(gesturePriorities).map((name) => provideBuiltIn(FLOW_GESTURES, () => ({ remove: name }))),
     { provide: FlowClock, useValue: clock },
     { provide: NodesState, useClass: FakeNodesState },
     { provide: EdgesState, useClass: FakeEdgesState },
--- a/packages/primitives/src/lib/input/gestures.spec.ts
+++ b/packages/primitives/src/lib/input/gestures.spec.ts
@@ -104,6 +104,11 @@ function gesture(
 const builtIn = (...classes: readonly FlowGestureClass[]): Provider[] =>
   classes.map((type) => provideBuiltIn(FLOW_GESTURES, () => type));
 
+/** The gestures of the library go, so that the ones of a test are alone. */
+const alone: Provider[] = Object.keys(gesturePriorities).map((name) =>
+  provideBuiltIn(FLOW_GESTURES, () => ({ remove: name })),
+);
+
 interface Setup {
   readonly options?: Partial<Record<string, unknown>>;
   readonly keys?: readonly ActivationKey[];
@@ -113,6 +118,7 @@ interface Setup {
 function setup(gestures: readonly FlowGestureClass[], { options = {}, keys = [], overrides = [] }: Setup = {}) {
   const clock = new FakeClock();
   const injector = createFlowInjector(
+    ...alone,
     ...builtIn(...gestures),
     { provide: FlowClock, useValue: clock },
     { provide: Keymap, useValue: fake(Keymap, { isActive: (key) => signal(keys.includes(key)) }) },
--- a/packages/primitives/src/lib/state/commands/default-flow-commands.spec.ts
+++ b/packages/primitives/src/lib/state/commands/default-flow-commands.spec.ts
@@ -40,7 +40,12 @@ import { whenReady } from '../../utils/maybe-promise';
 import { injectFlowCommands } from './index';
 
 const command = (id: string, answer: unknown = id): FlowCommand => ({ id, execute: () => answer });
-const ids = (commands: FlowCommands) => commands.list().map(({ id }) => id);
+/** The commands of the tests, and the one of this directory. The features of the library bring more. */
+const ids = (commands: FlowCommands) =>
+  commands
+    .list()
+    .map(({ id }) => id)
+    .filter((id) => id.startsWith('app.') || id === 'flow.setInteractive');
 
 function setup(...providers: Provider[]) {
   const problems: string[] = [];
```

## Alternatives considered

- Register the gestures and commands in another way: `provideBuiltIn` in the `provide.ts` of the feature is what the contracts ask for.
- An option of `createFlowInjector()` that leaves the library's own out: it would serve all three, but `testing-internal/` is shared, and a contract suite may want them.

## Meanwhile

These twelve tests fail on this branch, and no others.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/input/default-input-pipeline.spec.ts`.
