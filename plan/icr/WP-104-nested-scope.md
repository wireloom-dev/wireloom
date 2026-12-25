# WP-104: a flow inside a node of another flow must have services of its own

Status: done
Requested by: agent-104 on 2026-12-23
Blocks: US-104-10 for the plain case, a flow nested in a node without a provider between them

## Need

`adoptScope()` in `packages/primitives/src/lib/scope/provide-flow-scope.ts` takes the nearest outer `FlowScope` that is not claimed. A flow that makes its own scope never claims it. So a `wlFlow` inside a node of another `wlFlow` claims the scope of the outer flow, and both share one pipeline, one registry and one set of nodes. The second `attach()` even ends the listeners of the first.

Seen in a real browser with two nested `wlFlow` elements: `injector.get(InputPipeline)` gave the same object for both.

## Smallest change that would work

`packages/primitives/src/lib/scope/provide-flow-scope.ts`:

```diff
 function adoptScope(): FlowScope {
   const outer = inject(FlowScope, { skipSelf: true, optional: true });
-  if (!outer?.claim()) return createScope();
+  if (!outer?.claim()) {
+    const own = createScope();
+    own.claim();
+    return own;
+  }
```

And a test in `flow-scope.spec.ts`: two nested `wlFlow` elements have different `NodesState` instances.

## Alternatives considered

- Do nothing: nested flows need a `<wl-flow-provider>` around the inner one. Nobody would guess that, and the failure is silent.
- Detect it in the pipeline: it cannot, both flows have the same one.

## Meanwhile

The pipeline handles nested flows, and the browser test covers them with a `<wl-flow-provider>` between the two. The provider in that test (`default-input-pipeline.browser.spec.ts`, component `Nested`) can go with this change.

## Outcome

Already on main with WP-100, which found the same: a flow claims the scope it makes. The provider in the browser test is gone.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/scope/provide-flow-scope.ts`.
