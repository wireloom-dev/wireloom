# WP-030: the pan and zoom names in the glossary, and d3-zoom's four numbers in the defaults

Status: done
Requested by: agent-030 on 2026-12-23
Blocks: nothing, nice to have

## Need
1. `canPanZoom` and the `PanZoom…` types are not in the glossary.
2. US-103-05 wants the factor and the duration of a double click in the defaults table. They are constants in
   `interaction/panzoom` now, because `model/defaults.ts` is a shared path; so are the two numbers of a double tap.
3. The comment of `EventEffect.sample` in `interaction/session/protocol.ts` says `null` for a tick. The end of a wheel
   gesture is reported by a tick, and upstream passes the last event to `onMoveEnd`, as US-030-05 asks for.

## Smallest change that would work
1. A row **pan and zoom rules** in `docs/architecture/glossary.md`: `canPanZoom(sample, target, options, state)` answers
   with a `PanZoomVerdict`: `accept`, `prevent` (do nothing, but keep the page still) or `ignore`.
2. In `model/defaults.ts`, read from d3-zoom 3.0.1 `src/zoom.js`: `doubleClickZoomFactor: 2`,
   `doubleClickZoomDuration: 250`, `doubleTapDelay: 500`, `doubleTapDistance: 10`. `double-click.ts` and `pointers.ts`
   would read them.
3. "The input that caused it, `null` for a programmatic cause. An event a tick reports has the last input."

## Alternatives considered
For 3, `null` from the tick: the runtime would have to remember the last wheel event itself for `(moveEnd)`.

## Meanwhile
Everything is implemented as described here. Nothing waits.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
