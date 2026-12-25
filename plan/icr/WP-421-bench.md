# WP-421: the benchmark runs with the canvas edge layer

Status: done
Requested by: agent-421 on 2026-12-24
Blocks: US-421-01, "the benchmarks of WP-302 run with this layer"

## Need
`--edges canvas` ran with a stand-in in `apps/bench/src/app/canvas-lines.ts`, "until there is a package with a renderer". Now there is one. The layer needs its behaviours besides `EDGE_LAYER`, so an entry has to be a list of providers.

## Smallest change that would work
In `apps/bench/src/app/app.config.ts` an entry of `edgeLayers` returns `Provider[]`, and `canvas` is `() => provideCanvasEdgeLayer()`. `canvas-lines.ts` had no other user and is deleted. The copy of the documentation (`apps/docs/src/samples/plugins/canvas-lines.ts`) stays.


In `e2e/bench/scenarios.spec.ts` the scenarios `drag-selection` and `drag-parent` run with 1,200 nodes for the canvas. The stand-in drew every edge. This layer leaves selected edges and edges inside a group to SVG, above the nodes, and with 100 nodes there were no others, so there was no canvas to find. What the test expects is unchanged.

## Alternatives considered
A second name beside the stand-in: its numbers mean nothing, and somebody would read them.

## Meanwhile
Done on this branch, as agreed in advance with the integrator. `check-ownership` names these three files.

## Outcome

Accepted in advance by the integrator, in the task of WP-421.

Done, checked in the review of WP-310: see `apps/bench/src/app/app.config.ts`.
