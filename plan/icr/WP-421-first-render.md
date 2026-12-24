# WP-421: no SVG for edges a layer draws, when nothing is hydrated

Status: done
Requested by: agent-421 on 2026-12-24
Blocks: nothing, nice to have

## Need
`WlEdgeLayer.drawn` is empty until the first render is over, so a page that is rendered in the browser creates the SVG of every edge, draws the canvas and destroys the SVG in the same frame. After a server render that is right. Without one it is work nobody sees, and the first render with a canvas takes as long as with SVG (0.98 to 1.09 of its time, report of WP-421), although it needs none of those elements.

## Smallest change that would work
In `packages/primitives/src/lib/edge/wl-edge-layer.ts`, let `drawn` hold the wanted edges from the start when the platform is a browser and the application has no server content to hydrate. Two things have to stay: the failure path (`giveUp()` empties `drawn`, so the SVG comes one render later), and an SVG edge while a node is not measured yet, if a path without endpoints matters to somebody. I have not tried it, because the first render is being rewritten on `perf/first-render`.

## Alternatives considered
Nothing: the first render gains nothing, and everything after it is not affected.

## Meanwhile
The guide says that the canvas does not make the first render faster.

## Outcome

Done on `perf/edge-scene`. The edges a layer draws are left out of SVG from the first render on, unless the element of `wlEdgeLayer` has the content of the server: then they are SVG until the canvas is there, as before. A layer that gives up still brings the SVG back. An edge whose node is not measured yet has no SVG and is hidden in the scene; an SVG edge without end points shows nothing either. Numbers: "After the measurement of WP-422" in ADR-0023.
