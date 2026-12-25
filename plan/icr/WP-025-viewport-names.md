# WP-025: the viewport helpers in the glossary, and what a padding number means

Status: done
Requested by: agent-025 on 2026-12-23
Blocks: nothing, nice to have

## Need
1. Four names come from the WP-015 ADR and are not in the glossary, and `ZoomView` is new.
2. The comment of `PaddingWithUnit` in `packages/kernel/src/lib/model/options.ts` says a number is "a fraction of the
   size". Upstream at the pin reads a number as pixels, and so does `getViewportForBounds`.
3. The WP-015 ADR says `translateBy` ends in `constrain`, which clamps the zoom. Upstream does not clamp while panning:
   after `setViewport({ zoom: 20 })` a pan keeps the zoom of 20. The kernel follows upstream.

## Smallest change that would work
1. In `docs/architecture/glossary.md`, a row **viewport helpers** next to the geometry helpers:
   - `placeAt(viewport, zoom, screen, flow)`: the viewport that shows a flow point at a screen point, without limits.
   - `wheelZoomFactor(sample, isMac)`, `wheelPanDelta(sample, mode, isMac)`: a wheel sample as a zoom factor and as
     screen pixels.
   - `interpolateZoom(from, to)`, `interpolateLinear(from, to)`: the way between two `ZoomView`s,
     `[centerX, centerY, width]` in flow units.
2. In `options.ts`: "A number of pixels, or a string with a unit."
3. When the ADR is accepted: "`translateBy`: screen pixels, then constrain; the zoom stays, also outside the limits".

## Alternatives considered
Clamping the zoom in `translateBy`: the first pan after a programmatic zoom would jump.

## Meanwhile
Everything is implemented as described here.

## Outcome

Accepted 2026-12-23: 1 and 2 are done; 3 lands with WP-001, which accepts the ADR.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
