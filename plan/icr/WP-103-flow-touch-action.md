# WP-103: a pinch on a flow without a pane must not zoom the page

Status: done
Requested by: agent-103 on 2026-12-23
Blocks: the pinch of US-103-14 (`wlViewport` on own markup with nothing but `primitives.css`)

## Need

The input pipeline listens on the element of `wlFlow`, so a flow without a `wlPane` pans and zooms too. `packages/primitives/styles/primitives.css` sets `touch-action: none` on `.wl-pane`, `.wl-node` and `.wl-handle` only. Two fingers on a flow without a pane zoom the canvas **and** the page.

Measured in Chromium with touch events of the DevTools protocol, two fingers moved from 100 px to 200 px apart:

| Markup | Zoom of the canvas | Scale of the page |
| --- | --- | --- |
| `wlFlow > wlViewport` | 2 | 1.54 |
| the same, `touch-action: none` on the flow | 2 | 1 |
| `wlFlow > wlPane > wlViewport` | 2 | 1 |

## Smallest change that would work

```diff
   .wl-flow {
     position: relative;
     width: 100%;
     height: 100%;
     overflow: hidden;
     direction: ltr;
+    touch-action: none;
```

Not checked: panels of an application inside the flow. By the rules of CSS one that scrolls itself still scrolls with a finger, and a finger on one that does not no longer scrolls the page.

## Alternatives considered

- Say in the documentation that a flow needs a `wlPane`: the story promises that it does not.
- Write the style from `wlViewport`: it takes no pointer itself, so its `touch-action` does not count.

## Meanwhile

`viewport/wl-viewport.browser.spec.ts` has a `wlPane` around the viewport, and says why. The kit is not affected, its viewport is inside the pane.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/styles/primitives.css`.
