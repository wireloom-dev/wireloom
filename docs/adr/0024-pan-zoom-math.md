# ADR-0024: Pan and zoom on our own transform math

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-015, confirms [ADR-0014](0014-input-pipeline-and-gestures.md) for the viewport

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

- **Correction.** `translateBy` moves by screen pixels, then constrains. The zoom stays as it is, also when it is outside the limits: upstream does not clamp the zoom while panning.
- **Signatures as merged with WP-025**, which are the ones in force: `constrain` takes its limits one by one, `fitViewport` returns `null` when there is nothing to fit, and `constrainAutoPan` takes all dragged nodes with their extents.
- `beginMovement(event)` of `ViewportState` is how the gesture reports a movement by a user. It gives `(moveStart)`, `(move)` and `(moveEnd)`, and says whether the user moves it.

## Context

ADR-0011 replaces d3-zoom. This spike replayed 19 gesture traces through upstream `XYPanZoom` (pinned packages) and
through a prototype that holds the viewport in one signal, with the same DOM events on a fake clock.

## Decision

Own the math and the sessions. No d3 at run time. On every trace, in Chromium, Firefox and WebKit, the prototype is
within 1.6e-12 px and 1.6e-15 zoom of upstream (required: 0.5 px and 1e-6). No exception is needed.

### Kernel API, `viewport/` (WP-025)

Values: `Viewport`, `CoordinateExtent`, `XYPosition`, `Dimensions` of the kernel model. Screen points are relative to
the pane. Every function returns its argument when nothing changes, so a signal does not fire.

```ts
constrain(viewport, size, minZoom, maxZoom, translateExtent): Viewport
translateBy(viewport, dx, dy, limits): Viewport                  // screen pixels, then constrain
scaleTo(viewport, zoom, point, limits): Viewport                 // clamps; keeps `point` fixed; then constrain
scaleBy(viewport, factor, point, limits): Viewport
placeAt(viewport, zoom, screen, flow): Viewport                  // shows `flow` at `screen`; for a grabbed point
wheelZoomFactor(sample, mac): number                             // 2 ** (-deltaY * unit * pinch)
wheelPanDelta(sample, mode, mac): XYPosition                     // screen pixels, before panOnScrollSpeed
easeCubicInOut(t): number
interpolateZoom(from: View, to: View): (t) => View               // View = [centreX, centreY, width], flow units
interpolateLinear(from: View, to: View): (t) => View
createViewportTransition(from, to, { size, duration, ease, interpolate, point }): { duration, at(elapsed) }
```

`limits` is `{ size, minZoom, maxZoom, translateExtent }`.

- `constrain` is d3-zoom's: per axis, centre when the pane is larger than the extent, else push inside. It clamps
  `zoom` without moving `x` and `y`. A programmatic `setViewport` does **not** call it: upstream neither clamps nor
  constrains there. The initial viewport is clamped and constrained.
- The wheel `unit` is 0.002 for pixels, 0.05 for lines, 1 for pages; `pinch` is 10 for a wheel with `ctrlKey` on
  macOS, else 1. Panning counts a line as 20 pixels and a page as 1.
- Outside macOS, shift turns `deltaY` into horizontal panning unless the mode is `vertical`.
- A transition interpolates in view space around `point` (default: pane centre), `width` being the longer pane side
  divided by the zoom. That also holds for `linear`, which therefore is not linear in `x`, `y` or `zoom`. `at(0)`
  returns `from` and `at(duration)` returns `to`, both the given objects, so there is no rounding at the ends.

### Kernel API, `interaction/panzoom/` (WP-030)

```ts
canPanZoom(sample, target, options, state): 'accept' | 'prevent' | 'ignore'
stepPanZoom(session, input, viewport, context): { session, viewport, prevent, events, dragging?, contextMenu?, transition? }
```

`target` is `{ noPan, noWheel, nodeLike }`, resolved by the input pipeline from registered parts. `state` is
`{ userSelectionActive, connectionInProgress }`. `input` is a wheel, pointer down, move, up or cancel sample, a
double click, or a `tick`; `context` is the options, size, platform and time. The pressed keys are applied before
the gate, as React Flow does: `panOnDrag = !selectionKey && (panKey || panOnDrag)`, `panOnScroll = panKey ||
panOnScroll`. The gate and its 47 row tests are in the spike; the session is the body of `engine/panzoom.ts`.

A session keeps the grabbed flow point and the viewport object it last saw. When the viewport passed in is another
object, something else moved it and the flow point is taken again. The runtime must pass back the object it was given.

### Rules taken from upstream that look like bugs

Each is needed for equal traces and has a test or a trace.

1. Pan on scroll never consults the filter: it ignores `nopan`, `zoomOnScroll` and the rest except `nowheel`.
2. A wheel during a mouse drag shares the drag's anchor (d3 keeps one per element). A pointer down takes the anchor
   from an open wheel gesture.
3. No wheel zoom gesture starts when the zoom is already at the limit; the page still does not scroll.
4. A double click animates (250 ms) with the interpolation of the last programmatic change, read when it starts.
5. `panOnDrag: false` also disables touch pinch, because the filter rejects `touchstart`.
6. A pending transition lets the running one advance until it starts; only then does the old one resolve `false`.
   Its target (`zoomTo`, `zoomBy`) is computed from the viewport at that moment, not at the call.

A gesture ends a transition at once (resolves `false`), as do an instant change and auto-pan. A wheel gesture ends
150 ms after its last sample. A mouse press is ignored for 500 ms after a touch ends. A double tap is two first
touches within 500 ms, the second ending within 10 px of the first.

### Writing the transform

The runtime writes the viewport transform in the event handler, synchronously after the signal, as the WP-016
proposal also concludes. With the direct write a read in the same task is new in all three engines. With an Angular
binding it is still old in that task, and a read in the next protocol message after `mouse.wheel`, which is how the
upstream tests read, was still old 3 and 11 of 40 times in two WebKit runs.

## Tolerances for the differential tests

| Compared with the oracle | Tolerance |
|---|---|
| `constrain`, `scaleTo`, `translateBy` | 1e-9 px, 1e-12 zoom |
| `interpolateZoom`, `interpolateLinear` | 1e-9 relative per view component |
| Sessions replaying the traces | 1e-6 px, 1e-9 zoom (measured: 1.6e-12, 1.6e-15) |

## Known browser differences

Measured with Playwright's engines on Windows only:

- macOS detection is by user agent, so desktop Safari gets the macOS shift and pinch rules; traces differ between
  engines for that reason, equally in both implementations.
- Synthetic `mouse.wheel` reports `deltaMode` 0 and the same deltas in all three.
- `new Touch()` is not available in every engine; a test builds touch events by hand.

**Not measured:** a physical mouse wheel, precision trackpad or touch screen. Upstream's source says Firefox reports
lines for a wheel; whether Safari delivers a trackpad pinch as a wheel with `ctrlKey` or only as `gesture*` events is
open. Open the spike page with `?measure` on those devices before WP-103 is called done.

## Licence

`constrain`, the zoom-around arithmetic, the wheel factor (d3-zoom 3.0.1) and `interpolateZoom` (d3-interpolate
3.0.2) are adapted, both ISC, (c) Mike Bostock. `NOTICE` at the root already carries that entry; the kernel files
that take these functions name the source in their header.

## Consequences

- WP-001 declares the viewport as one signal, `TransitionOptions { duration, ease, interpolate }` resolving to
  `Promise<boolean>`, the gate's verdict type and the three target flags, and a clock with `now`, `frame` and
  `timeout` that both this and the input pipeline use.
- WP-030 adds move start, move and move end, the dragging flag and the right-button context menu, which the
  prototype does not have and no trace compares.
