# WP-304: the context menu of the pane while the pan key is held

Status: done
Requested by: agent-304 on 2026-12-24
Blocks: nothing in WP-304: the difference is recorded with this request as its reference (US-304-08)

## Need

With `panOnDrag: [1, 2]` the pan owns the menu of the right button, and reports it when the button comes up without a drag. While the pan key (Space) is held, only the left button pans. The pipeline still leaves the menu to the pan, so `(paneContextMenu)` is not told at all and the menu of the browser is suppressed as well.

React Flow tells it: with the key its `panOnDrag` is `true`, not the list (`FlowRenderer`), and `Pane` leaves the menu to the pan only for a list.

Scenario: `selection: context menus while Space pans`; seed 21.

## Smallest change that would work

`packages/primitives/src/lib/input/default-input-pipeline.ts`, in `isMenuOfPan`:

```diff
       pan.includes(rightButton) &&
+      // With the key the left button pans, and no other.
+      !untracked(this.keymap().isActive('pan')) &&
```

Tried here together with the other requests of WP-304 and taken back: `ng test primitives` passes, and the scenario becomes equal.

## Alternatives considered

- Do nothing: a menu that does not open while a key is held. Small, and so is the fix.

## Meanwhile

`context-menu-while-the-pan-key-is-held` in `e2e/conformance/known.ts` classifies the difference as filed. With the fix nothing shows it any more, and the suite then fails until the entry is removed. Remove both in one commit, and run `CONFORMANCE_REFERENCE=live pnpm exec playwright test -c e2e/conformance/playwright.config.ts`.

## Outcome

Accepted 2026-12-24. Applied as proposed. Test: `default-input-pipeline.browser.spec.ts`, opens no menu when the right button pans.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/input/default-input-pipeline.ts`.
