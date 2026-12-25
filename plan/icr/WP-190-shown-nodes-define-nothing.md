# WP-190: the nodes of the test helper `ShownNodes` are defined twice

Status: done
Requested by: agent-190 on 2026-12-24
Blocks: a green `pnpm verify`. **It has to land with this branch.**

## Need

`ShownNodes` gives a headless flow an array for the specs, and provides `ENTITY_ORIGIN: 'array'` so that `wlNode` only shows its nodes. It sits on the element of `wlFlow`, whose scope provides `'directive'` for the same token, and there the scope wins. Nobody saw it while the directive source was a stub. Now every node of these specs is defined by the array and by its element. The array came first and counts, so almost nothing changes, except in `resize.spec.ts` › ends quietly when the node is removed: the array drops the node, and the one of the element takes its place.

The kit is not affected: `NodeWrapper` and `EdgeWrapper` provide the token on the element of the node, below the flow.

## Smallest change that would work

`packages/primitives/src/lib/node/shown-nodes.test-d.ts`:

```diff
diff --git a/packages/primitives/src/lib/node/shown-nodes.test-d.ts b/packages/primitives/src/lib/node/shown-nodes.test-d.ts
index af39a97..46cc3d6 100644
--- a/packages/primitives/src/lib/node/shown-nodes.test-d.ts
+++ b/packages/primitives/src/lib/node/shown-nodes.test-d.ts
@@ -1,7 +1,7 @@
 import { Directive, inject, model, signal, type OnChanges } from '@angular/core';
 import type { Node } from '@wireloom/kernel';
-import { InputPipeline, NodesState } from '../contracts';
-import { ENTITY_ORIGIN } from '../tokens';
+import { DirectiveSources, InputPipeline, NodesState } from '../contracts';
+import { noop } from '../utils/noop';
 
 /*
  * What the specs of this directory share. It has no test in it: with this name it may use the test
@@ -9,11 +9,7 @@ import { ENTITY_ORIGIN } from '../tokens';
  */
 
 /** Gives a headless flow the nodes of an array, as the kit does; `wlNode` then only shows them. */
-@Directive({
-  selector: '[wlFlow][appNodes]',
-  exportAs: 'appNodes',
-  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
-})
+@Directive({ selector: '[wlFlow][appNodes]', exportAs: 'appNodes' })
 export class ShownNodes implements OnChanges {
   readonly appNodes = model.required<readonly Node[]>();
   readonly state = inject(NodesState);
@@ -26,6 +22,11 @@ export class ShownNodes implements OnChanges {
     },
   });
 
+  constructor() {
+    // Not `ENTITY_ORIGIN`: `wlFlow` provides it on the same element, and one of the two wins.
+    inject(DirectiveSources).defineNode = noop;
+  }
+
   ngOnChanges(): void {
     this.binding.sync();
   }
```

Tried on this branch: all 1253 unit tests of the primitives pass; without it one fails. Then reverted.

## Alternatives considered

- Provide the token on each `wlNode` of these specs: right, and a change in about fifteen files.
- Import `ShownNodes` after `WlFlow` everywhere: depends on the order in which Angular matches directives.
- Let the scope not provide `ENTITY_ORIGIN`: then a flow inside a node of the kit would not take its own elements.

## Meanwhile

The branch is red in that one test.

## Outcome

Accepted 2026-12-24 as proposed. Applied on the branch of WP-190.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/node/shown-nodes.test-d.ts`.
