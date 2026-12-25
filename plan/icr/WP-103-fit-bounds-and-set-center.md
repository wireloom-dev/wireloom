# WP-103: WP-160 needs to write two methods in a file of WP-103

Status: done
Requested by: agent-103 on 2026-12-23
Blocks: the gate `contracts` of this branch; `fitBounds` and `setCenter` of WP-160

## Need

`setCenter()` and `fitBounds()` are methods of the contract `ViewportState`, so they are in `packages/primitives/src/lib/state/viewport/default-viewport-state.ts`, which WP-103 owns. The brief of WP-160 builds them, but gives it only `fit-view/**` and `intersections/**`. They throw `Not implemented yet: WP-160.` until then.

`tools/build/check-contracts.mjs` wants the owner of a stub to own its file, so `pnpm verify` fails: "default-viewport-state.ts is a stub of WP-160, which does not own it".

## Smallest change that would work

In `plan/manifest/wave-3-features.mjs`, for WP-160, and render the plan again:

```diff
-    owns: prim('fit-view', 'intersections'),
+    owns: prim('fit-view', 'intersections', 'state/viewport'),
```

Tried: `check-contracts` and `plan:validate` pass with it, because WP-160 comes after WP-103. The file alone in the list does not pass, `check-contracts` wants a barrel. WP-160 needs only the two methods and their tests. `moveTo()` does the transition, the events and the promise, so each is one kernel call:

```ts
override setCenter(x: number, y: number, options: SetCenterOptions = {}): Promise<boolean> {
  return this.moveTo(() => getViewportForCenter(/* … */), options);
}
```

## Alternatives considered

- WP-103 writes them: the brief and the integrator say they belong to WP-160, whose stories test them.
- WP-160 calls `setViewport()` from its controller, and the two methods leave the contract: the flow instance would have to know which service to ask.

## Meanwhile

The two methods throw. Nothing in WP-103 calls them.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/state/viewport/default-viewport-state.ts`.
