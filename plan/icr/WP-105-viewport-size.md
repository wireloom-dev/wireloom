# WP-105: the stub of `ViewportState` should keep the size it is given

Status: done
Requested by: agent-105 on 2026-12-23
Blocks: `pnpm verify` on `wp/105-clock-measurement` (the end-to-end step), so the merge of WP-105. WP-103 depends on WP-105 and cannot come first.

## Need

The measurer now measures the container of every flow and calls `ViewportState.setSize()`, as the contract says. The stub of WP-103 throws there. The error ends in the console, and `e2e/parity/empty.spec.ts` and `e2e/ssr/hydration.spec.ts` expect an empty console.

## Smallest change that would work

`packages/primitives/src/lib/state/viewport/default-viewport-state.ts`:

```diff
-  override readonly size = signal<Dimensions>({ width: 0, height: 0 }).asReadonly();
+  override readonly size = signal<Dimensions>({ width: 0, height: 0 });
...
-  override setSize(): void {
-    notImplemented('WP-103');
-  }
+  override setSize(size: Dimensions): void {
+    this.size.set(size);
+  }
```

`packages/primitives/src/lib/state/viewport/stubs.spec.ts`: take the call of `setSize` out of `expectNotImplemented` and expect the size to be kept:

```diff
-      () => {
-        state.setSize({ width: 1, height: 1 });
-      },
...
+    state.setSize({ width: 1, height: 1 });
+    expect(state.size()).toEqual({ width: 1, height: 1 });
```

## Alternatives considered

- Catch the error of the stub in the measurer. It would ship code that hides an error, and somebody would have to remember to delete it.
- Do not measure the container until WP-103 is there. Then US-105-03 is not met, and WP-103 has no size to work with.

## Meanwhile

The measurer is written against the contract and tested with `FakeViewportState`. Nothing in WP-105 changes when this is answered.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/state/viewport/default-viewport-state.ts`.
