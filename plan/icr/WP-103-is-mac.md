# WP-103: `injectIsMac()` moves to `utils/`

Status: done
Requested by: agent-103 on 2026-12-23
Blocks: nothing, nice to have

## Need

The wheel is read differently on macOS (shift, the pinch of a trackpad), so the pan and zoom gestures need the same test as the keymap. `injectIsMac()` is in `keyboard/platform.ts`, and a feature may not import another feature.

## Smallest change that would work

Move `injectIsMac()` from `packages/primitives/src/lib/keyboard/platform.ts` to `packages/primitives/src/lib/utils/is-mac.ts`, import it from there in `keyboard/` and in `viewport/pan-zoom.ts`, and delete `packages/primitives/src/lib/viewport/is-mac.ts`.

## Alternatives considered

- Two copies, as now: they can drift apart, and a test that fakes the platform has to know both.

## Meanwhile

`viewport/is-mac.ts` is a copy.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/utils/is-mac.ts`.
