# WP-104: end the input of a flow before its services

Status: done
Requested by: agent-104 on 2026-12-23
Blocks: US-104-09 for gestures that look a service up lazily: "a gesture is cancelled when the flow is destroyed" and "a cancelled gesture rolls back its live transaction"

## Need

When a flow is destroyed, `FlowScope.destroy()` runs first and the `Unregister` of `InputPipeline.attach()` after it, because `WlFlow` registers it later. The pipeline therefore cancels its sessions from its own `DestroyRef`, while the injector of the flow is already marked as destroyed. A session whose `cancel()` uses a service from `injectLazy()` then throws `NG0205: Injector has already been destroyed`, as every call of the function `injectLazy()` returns looks the service up again. A service that was made before the pipeline may also have ended already.

Confirmed with a test: a gesture with `injectLazy(FlowTransactions)`, a press, `fixture.destroy()`.

## Smallest change that would work

`packages/primitives/src/lib/scope/flow-scope.ts`: the scope detaches the input first.

```diff
   /** Ends every service. */
   destroy(): void {
+    this.beforeDestroy();
     (this.injector as Injector & { destroy(): void }).destroy();
   }
+  /** Runs before the services end, while they can still be used. */
+  beforeDestroy: Unregister = noop;
```

`packages/primitives/src/lib/flow/wl-flow.ts`, in `afterNextRender`:

```diff
-      destroyRef.onDestroy(injector.get(InputPipeline).attach(element));
+      const detach = injector.get(InputPipeline).attach(element);
+      this.scope.beforeDestroy = detach;
+      destroyRef.onDestroy(detach);
```

`attach()` returns a function that can be called twice, so nothing else changes.

## Alternatives considered

- Let `injectLazy()` keep what it found: helps when the service was used before, not in general.
- Do nothing: gestures must inject with `inject()` what `cancel()` needs. That is not possible for services that refer to each other in circles.

## Meanwhile

The pipeline cancels its sessions when the scope ends, which is tested. Gestures should inject `FlowTransactions` with `inject()`.

## Outcome

Accepted 2026-12-23, as `FlowScope.beforeRelease`. It runs in `release()`, so it also holds for a flow under a `<wl-flow-provider>`, whose services stay. Tested in `default-input-pipeline.browser.spec.ts`.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/scope/flow-scope.ts`.
