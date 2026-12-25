# WP-312, first part: memory, and nodes that move together

Branch: `wp/312-stabilise-perf` · Agent: agent-312 · 2026-12-24

This is not the report of the work package. WP-312 is done when `WP-312.md` is on `main`; the two official runs of the benchmark belong to that.

## How it was measured

- All programs ran on 14 of 20 threads with low priority. Both sides of every comparison ran under this cap, in turns, with nothing else of ours running. React Flow was capped alike.
- "Base" is the branch before this work (`3249579`).
- The scenarios are the ones of `e2e/bench`: headless Chromium that draws in software, processor time of the main thread per step.
- The frames of the animation were drawn by the graphics card (ANGLE, Direct3D 11, RTX 3080), because software drawing is not what a user sees.
- The heap is the JavaScript heap after a garbage collection. The cap does not change it.

## Memory

MB, and in brackets the share of React Flow.

| State | 1,000: React Flow | base | now | 5,000: React Flow | base | now |
|---|---|---|---|---|---|---|
| idle | 28.0 | 24.6 (0.88) | 21.1 (0.76) | 124.7 | 101.5 (0.81) | 84.3 (0.68) |
| after a drag | 24.7 | 25.1 (1.02) | 21.6 (0.87) | 107.0 | 102.3 (0.96) | 85.0 (0.80) |
| after a pan | 24.7 | 25.1 (1.02) | 21.6 (0.88) | 107.0 | 102.3 (0.96) | 85.1 (0.80) |
| after a zoom | 24.7 | 25.2 (1.02) | 21.7 (0.88) | 107.0 | 102.4 (0.96) | 85.2 (0.80) |
| after a marquee | 25.8 | 27.2 (1.05) | 23.6 (0.92) | 111.4 | 110.7 (0.99) | 93.0 (0.83) |
| after select all | 30.6 | 28.1 (0.92) | 24.5 (0.80) | 134.6 | 115.3 (0.86) | 97.1 (0.72) |
| after replace all | 28.6 | 26.8 (0.94) | 23.5 (0.82) | 125.4 | 107.3 (0.86) | 90.0 (0.72) |
| after an animation | 31.2 | 27.5 (0.88) | 24.3 (0.78) | 136.9 | 108.8 (0.80) | 92.5 (0.68) |
| flow destroyed | 5.5 | 6.9 (1.25) | 7.0 (1.26) | 9.5 | 9.4 (0.99) | 9.4 (0.99) |

**Not met:** the page after the flow is destroyed, at 1,000 nodes. 3.0 MB of the 7.0 are the page before a flow is mounted (React Flow: 2.4), and the rest is mostly compiled code. It does not grow with the nodes.

**No leak.** 300 flows of 100 nodes, mounted and destroyed: 2.6 KB per flow, 2.3 KB with React Flow. About 2.0 KB of ours is compiled code, none of it is an object of the library, and the number of DOM nodes and listeners stays the same.

**What the bytes are,** per node, measured before the last of the memory changes: 15.2 KB hang on the window, mostly the views of Angular, 14.2 KB are held from the C++ side of the browser, and about 6 KB on the objects of the library (`WlHandle` 2.8, of which most is Angular's input signals at about 100 B each, `WlNodeView` 1.5, `NodeEntities` 1.2, `EdgeWrapper` 0.65). I have not worked out a lowest possible number; the goal of 1.0 did not need one.

**The DOM count,** 13,860 against 8,927 at 1,000 nodes: the difference is empty comments that Angular uses as anchors, 2 per node (`ng-container` of `wlKitNodeHost`, `ng-template #builtIn`) and 2.9 per edge (two `@if`/`@else` in the `g`, one `@if (drawing())` in the `svg`). They cost 473 B per node, 2 % of the heap, and have no style and no layout. The ways to remove them were built and dropped in ADR-0032.

## Nodes that move together

`animateNodes()` with all nodes, drawn by the graphics card, medians. At 1,000 nodes 7 rounds.

| | ms per frame | of it script | frames per second |
|---|---|---|---|
| 1,000: React Flow | 85.8 | 59.7 | 11.9 |
| 1,000: base | 43.2 | 18.5 | 24.3 |
| 1,000: now | 39.3 | 15.7 | 26.0 |
| 1,000: only the elements, moved by a loop | 27.5 | | 36 |
| 5,000: React Flow (2 rounds) | 507 | | 1.9 |
| 5,000: base (2 rounds) | 305 | | 3.6 |
| 5,000: now (2 rounds) | 268 | 97.6 | |
| 5,000: only the elements (2 rounds) | 154 | | 5.9 |

**Not met: 60 frames per second with 1,000 nodes.** The bare nodes and edges, moved by a loop without any library, reach 36 on this machine under the cap, React Flow's elements 36.5. Only the nodes: 67. Only the edges: 52. So 60 is out of reach with an SVG path per edge and an element per node. About 12 ms per frame above the bare elements are ours; 58 are React Flow's.

A later run at 5,000 nodes (6 rounds) gave 243 ms for the same code, against 268 above. Compare only within a run.

## Dragging many with `onlyRenderVisibleElements`

A dragged node out of view has no element now, except the one under the pointer and those without a size or handles. New scenario `drag-culled`: 1,000 nodes, all selected, 6 rounds.

| | ms per step | of it script |
|---|---|---|
| before | 26.0 | 19.0 |
| now | 15.7 (0.60) | 13.3 |
| React Flow | 24.8 | 15.9 |

Without the option nothing changes (`drag-selection` 0.994). It differs from xyflow in which elements exist during a drag: `docs/adr/0035-carried-nodes.md`.

## No scenario is slower

Median of the pairs, against the base; below 1 is faster. The column "memory" is the memory change alone, "edge path" has the edge path as well.

| Scenario | 1,000: memory | 1,000: edge path | 5,000: memory |
|---|---|---|---|
| first-render | 0.954 | 0.945 | 0.977 |
| replace-all | 0.983 | 0.980 | 0.983 |
| select-all | 0.957 | 0.971 | 0.987 |
| drag-one | 0.858 | | 0.994 |
| drag-selection | 0.955 | 0.934 | 0.960 |
| pan | 0.949 | | 1.013 |
| zoom | 1.000 | 1.010 | 0.979 |
| marquee | 0.987 | 0.993 | 1.002 |

- 1,000: 6 rounds, `drag-one` and `pan` 5 rounds. 5,000: 4 rounds; one round of `drag-one` and `drag-selection` was disturbed by another program and is left out.
- `pan` at 5,000 was 1.3 % slower in those 4 rounds, so it was taken again with 7 rounds: 1.005 with the edge path, 1.004 with everything. A pan runs 0.4 ms of script of 83.
- At 5,000 the edge path was measured alone only for `pan` and the animation. The other scenarios ran there with the edge path and the dropped change below together: 0.962 to 1.016.

## The accessibility work (WP-313) costs nothing that can be measured

`land/batch-9` (`479de73`) against `main` before it (`2abec7d`), without any change of this branch. Median of the pairs, 9 rounds at 1,000 and 5 at 5,000.

| Scenario | 1,000 | 5,000 |
|---|---|---|
| first-render | 1.004 | 1.011 |
| replace-all | 1.004 | 1.010 |
| select-all | 0.984 | 0.997 |
| marquee | 1.010 | 1.000 |

The 1 % at 5,000 nodes is within what the runs differ. Nothing was changed for it and no name was removed.

## The final state against `main`

`land/batch-12` (`03d0cc0`, the same files as `main` at `0ceb0ff`) against this branch with it merged in (`81196a3`). Median of the pairs, 7 rounds at 1,000 and 4 at 5,000.

| Scenario | 1,000 | 5,000 |
|---|---|---|
| first-render | 0.979 | 0.983 |
| replace-all | 1.003 | 0.985 |
| select-all | 1.016 | 0.992 |
| drag-one | 1.001 | 0.947 |
| drag-selection | 0.965 | 0.966 |
| drag-culled | 0.575 | |
| pan | 0.980 | 0.973 |
| zoom | 1.004 | 0.984 |
| marquee | 0.998 | 0.990 |

`select-all` at 1,000 is noise: its lower quartile is 0.971, and the same code before the merge gave 0.970 in 9 rounds.

The animation of 1,000 nodes in the same run, 5 rounds: 35.4 ms per frame (27.8 frames per second), `main` 38.9 (26.2), React Flow 81.9 (12.5). The heap at 1,000 nodes, one page each: idle 21.2 MB against 28.0 (0.76), and every other row of the table above within 0.01 of its share.

## Bytes

Minified and compressed. Each row is the state after the change.

| | `primitives` (61,500) | `core` (25,000) | application (90,000) |
|---|---|---|---|
| base | 61,436 | 14,046 | 88,480 |
| smaller heap | 61,681 (+245) | 14,264 (+218) | 88,938 (+458) |
| path of a moved edge | 61,681 (0) | 14,365 (+101) | 89,043 (+105) |
| carried nodes | 61,901 (+220) | 14,365 (0) | 89,254 (+211) |
| `land/batch-12` alone | 61,429 | 14,619 | 89,284 |
| `land/batch-12` with this branch | 61,454 (+25) | 14,932 (+313) | 89,658 (+374) |

What the first three rows cost in `primitives` was saved again in `1f569ff`: what nodes and edges do alike is there once. No limit was changed. 46 B are left in `primitives`.

`land/batch-12` has moved on since (`faf199c`, with WP-424). It is not merged here. The two merge without a conflict, and together `primitives` has 61,483 B, `core` 14,932 and the application 89,687. No test ran on that state.

## Dropped

| What | Why |
|---|---|
| A shorter way through the transaction for a step that only moves nodes | 1,000: 39.7 ms with it, 39.3 without. 5,000: 242 and 243. It saved 3 ms of script of 89 and cost 0.36 kB. |
| Doing without the transforms of the handles | They seemed to cost 17 ms per frame, but that compared runs from before and after the cap. Under the same cap it was 26.2 against 27.5 ms. |
| One mover for `journey.ts` and `node-animation.ts` | Their own time is 0.1 ms per frame. |

One of the savings of bytes, an object spread that ran for every node, made replace all and select all 2 to 3 % slower at 1,000 nodes. It was found by comparing five states and taken out again (`4b717ea`).

The first version of the edge path made select all 10 to 17 % slower, because it wrote `d` also when only the look had changed. It is repaired and has a test.

## Adding, deleting and selecting: a plan, not a change

This turned out large, so it is left out. Nothing of it is on the branch.

Measured with 10,000 nodes, canvas edges and `onlyRenderVisibleElements`, processor time per operation from a profile of 20:

| | total | what goes through the whole graph |
|---|---|---|
| add one | 6.2 ms | `arrayNodes()` 0.9, the order check of the spatial index 0.3 |
| delete one | 16.1 ms | `deleteElements()` 3.4 (`getElementsToRemove`, reading every edge), `arrayNodes()` 0.8 or more, the spatial index 1.0, `invert` 0.3 |
| select all | 39 ms | 14 are the copies the application makes itself; `replaceArray` 6.5 to 8, `take` and `fill` of the edges about 4 |

So adding is already near the 3 ms that were hoped for; the rest of it is Angular and the browser. Deleting is where something can be won. Select all changes every element, so it cannot avoid going through all of them.

Steps, each one a commit with its own comparison:

1. **Property tests first.** Random sequences of add, delete, replace, reorder, select, drafts, undo and arrays that come in, against the present code: order, `getNodes()` and `[(nodes)]` right after a write, `nodesIn()`, the written arrays.
2. **Deletion.** Ask the edge index for the edges of the removed nodes instead of reading all of them. The order of the answer has to stay: attached edges first, each group in the order of the array. `deletable` from the default options has to count. About 3 ms, no change of the states.
3. **Spatial index.** `KeptIndex.catchUp` needs no order check when ids were only appended or removed. `NodesState` and `EdgesState` have to say so, or the check compares only the ends of the lists. About 1 ms.
4. **`arrayNodes()`.** Append and cut instead of building the list again. The array is handed out, so it has to be copied once before it is changed. About 1 ms.
5. **`DefaultEdgesState.fill()`.** The same for a write that adds or removes edges only.
6. **The write-back at most once in a frame: I advise against it.** `[(nodes)]` is documented to hold the change when the call returns (ADR-0031). A delay would break that, and the copy is a small part of the time.

## Gates

No full `pnpm verify`, as agreed. The last commit of code is `1a3c9ee`. It differs from `81196a3` by one comment and the line of the API report that belongs to it, so what does not depend on those ran on `81196a3` only.

| On `1a3c9ee` | Result |
|---|---|
| type check, build of the libraries and of all applications | passed |
| lint and format of the files of this branch | passed |
| API report, sizes, documentation tests, ownership | passed |
| primitives | 1,606 tests, and 78 in the browser |
| end to end: conformance (Chromium) | 257 passed |
| end to end: parity (Chromium) | 83 upstream tests passed, 7 skipped; 38 of 38 of ours |

| On `81196a3` | Result |
|---|---|
| kernel, kit and examples (with `many-flows.browser.spec.ts`), extensions, coverage limits | passed |
| styles, contracts, kernel vocabulary, no upstream code, plan, import cycles | passed |
| end to end, Chromium: benchmark pages 52, server rendering 602, accessibility 123, declarative 21, examples 288 | passed |

The benchmark pages run in Chromium only, by their own settings.

The example pages in Firefox and WebKit, on `1a3c9ee`: 558 passed, 13 skipped, 5 failed. Four of the five passed when they ran alone, three times each: `controlled-viewport` (Firefox), and in WebKit `animated-edges renders`, `context-menu` and the axe test of the shapes. The fifth, `clipboard.spec.ts:107` in WebKit ("in a text field the keys belong to the browser"), fails every time, and just the same with the packages of `land/batch-12` (`03d0cc0`) in place of these. So it is not from this branch; I have not looked for the cause.

Not run: the end to end tests of the documentation application.

## A failure that was not from here

`packages/core/minimap/minimap.spec.ts`, "schedules nothing: a flow with it asks for as many timers and listeners as one without", failed with `NG0201: No provider found for InjectionToken has map`. That was on the base (`land/batch-7`); it passes since `land/batch-12` is merged in.

## Interface change requests

`plan/icr/WP-312-handle-hooks.md`: `WlHandle` has other lifecycle hooks, so its API report changes. Open.
