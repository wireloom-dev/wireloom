# WP-424: an export has the edges that a canvas draws

Status: accepted
Requested by: agent-424-lod on 2026-12-25
Blocks: nothing. The guide of the canvas says it

## Need

`WlExport` copies elements. With `provideCanvasEdgeLayer()` or `provideWebglEdgeLayer()` most edges have none. The export copies the canvas as an image instead, and that has what the flow shows at the moment, in the pixels of the screen. In a diagram of four nodes in a row, two of them in view, the picture of the whole diagram has all nodes, no line of an edge, and an image of the part in view. `problems` names all three edges, also the ones that can be seen. It has been so since there is a canvas; the level of detail did not change it.

## Smallest change that would work

`isWhole()` and `drawPicture()` in `packages/plugins/export` already know which edges have no element. For as long as an export of the whole diagram takes, the layer would draw nothing and every edge would be SVG, as for the nodes with `nodeFilter`. That needs a switch in the contract `EdgeLayer` or in `WlEdgeLayer`, which is the primitives', about 30 bytes by the example of `nodeFilter`. Not built and not measured. 100,000 edges in SVG take more than the two seconds an export waits, so the guide would still have to name a limit.

## Alternatives considered

- The layer draws the whole diagram on a canvas of its own size for the export. No limit at 100,000 edges, but the lines are pixels in an SVG file, and each renderer has to do it.

## Meanwhile

The guide of the canvas says what such an image lacks.

## Outcome

Accepted for after 1.0. The primitives have 17 B left, and no extension is published with 1.0. Until then the guide of the canvas says it and `problems` names every edge without an element, so nobody gets an incomplete picture without a word.
