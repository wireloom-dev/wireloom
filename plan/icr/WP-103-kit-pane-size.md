# WP-103: the pane of the kit needs a size

Status: done
Requested by: agent-103 on 2026-12-23
Blocks: every upstream test this package has to pass (`pane.spec.ts`), beside the edges they wait for (WP-120)

## Need

`div[wlKitPane]` (`packages/core/src/lib/pane/pane.ts`, stub of WP-140) has the class `angular-flow__pane` and nothing that gives it a box. React Flow writes `position: absolute; width: 100%; height: 100%; top: 0; left: 0` inline on its pane (`containerStyle`), so the stylesheet of the kit, which follows upstream's, has no such rule. In the examples application the pane is `position: static` and 1280 × 0 px.

The input arrives all the same, because the `::before` of the pane covers the flow. Playwright calls the pane hidden, so `pane.hover()` waits until the test times out.

## Smallest change that would work

In `packages/core/src/lib/pane/pane.ts`:

```diff
-  host: { class: 'angular-flow__pane' },
+  host: { class: 'angular-flow__pane', style: 'position: absolute; width: 100%; height: 100%; top: 0; left: 0' },
```

With the pane given that size by a script, the actions of the tests of this package have the right result in Chromium, Firefox and WebKit.

## Alternatives considered

- The class `angular-flow__container`: the same box, but upstream does not have it on the pane.
- Leave it to WP-140: that package comes after WP-110, WP-111 and WP-120. The tests of this one could pass as soon as WP-120 is on `main`.

## Meanwhile

Nothing waits. The tests are reported as pending.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/core/src/lib/pane/pane.ts`.
