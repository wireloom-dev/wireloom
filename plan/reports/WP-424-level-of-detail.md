# WP-424 · Level of detail without elements

Branch: `wp/424-level-of-detail` · Agent: agent-424-lod · Finished: 2026-12-25

## What was built

1. **Raised edges are counted without asking every edge** (`324b3f1`, request `WP-424-raised-edges`). The canvas layer goes through the selected edges and the connections of the selected nodes. The children of a selected group need no counting: an edge at a node inside a group has a z-index of its own, and such an edge is SVG anyway. A test holds that.
2. **A filter for the nodes that get an element** (`2d1b3cb`, a commit of its own, request `WP-424-rendered-nodes`): `SpatialService.nodeFilter`. It stands between the nodes and `visibleNodeIds`, which the kit and headless templates read already. `onlyRenderVisibleElements` decides the same thing in the same place, but only by what is in view.
3. **The level of detail takes the elements away** (`7d2f419`). Below the zoom the elements leave the page, and the canvas draws a rectangle and a label for each, also with WebGL, whose labels are on that canvas too. `levelOfDetail.label` gives the text. Off by default.
4. **The names of edges on the canvas come from the message table** (`cd5e6f3`, request `WP-313-names-on-the-canvas`). The sentence to remove from `docs/guides/accessibility.md` is not in that file and never was in its history, so the guide is unchanged.

`land/batch-12` is merged twice, the second time with the last part of WP-310 (`82b1011`).

### No cache of glyphs of our own

The brief asks for one. I measured first, a step of a pan with labels for 1,000 and 3,000 nodes: `fillText` 1.6 and 2.8 ms, a picture of each label 1.5 and 2.6, a picture of each letter 8.8 and 15.9. The browser has such a cache itself. So the canvas calls `fillText`, and all rectangles are one path: 1.4 ms for 10,000 and 4.2 for 30,000, against 7 and 18 for one call each.

### Coming back

Nodes in view come back eight in a frame. The others come 100 at a time, when nothing has moved for three frames: with thousands of elements in the page, a frame in which eight come takes as long as one in which 100 do, and 10,000 took 56 seconds in slices of eight.

## Measurements

Chromium with a graphics card, i9-10900KF and RTX 3080, window of 1200 × 800, through `quiet.mjs`, before and after in turns. **All numbers are capped**: 14 of 20 threads, low priority. Milliseconds a step, the median. "Before" is `5f55259`; "after" was measured before `land/batch-12` was merged, and not again after it. 10,000 nodes with culling: two rounds, both given. Everything else at 10,000 and 30,000: one round. "Culling" is `onlyRenderVisibleElements`. The limit is a zoom of 0.3.

| All nodes in view | Pan before | after | Zoom before | after | Move a node before | after |
|---|---|---|---|---|---|---|
| 10,000, canvas | 13.4 | **3.7** | 13.7 | 3.7 | 28 | 3.9 |
| 10,000, canvas, culling | 80, 84 | **42, 39** | 30, 31 | 8.5, 8.8 | 46, 46 | 8.9, 9.0 |
| 10,000, WebGL, culling | 85, 89 | **44, 44** | 29, 29 | 7.4, 7.1 | 44, 44 | 7.6, 7.2 |
| 30,000, canvas | 42 | **11** | 42 | 9.9 | 90 | 11 |
| 30,000, WebGL | 38 | **6.5** | 37 | 6.0 | 82 | 6.0 |
| 30,000, canvas, culling | 307 | **132** | 91 | 30 | 147 | 29 |

| Canvas | Heap MB before | after | DOM nodes before | after | Renderer process MB before | after |
|---|---|---|---|---|---|---|
| 10,000 | 181 | 41 | 90,048 | 48 | 389 | 87 |
| 10,000, culling | 193 | 57 | 90,052 | 52 | 448 | 103 |
| 30,000, canvas and WebGL | 537 | 117 | 270,052 | 52 | 1,140 | 203 |
| 30,000, culling | 572 | 164 | 270,048 | 48 | 1,199 | 261 |

| Crossing the limit, 10,000 nodes | Before | After |
|---|---|---|
| Out, culling, longest frame | 1,188 and 1,248 ms | 175 to 195 ms |
| In, culling | one frame of 307 to 347 ms | 9 frames, 39 to 42 ms in all, the longest 9 |
| Out, no culling, longest frame | 294 ms | 238 ms |
| In, no culling | one frame of 198 ms | 307 frames, 10.2 s in all, median 27 ms, longest 121 |

| Drag of one node, 100,000 nodes, zoom 1 | Before | After |
|---|---|---|
| Two rounds | 9.4, 9.9 | **1.5, 1.5** |

## Acceptance criteria

| Criterion | Result | Evidence |
|---|---|---|
| Drag of one node at 100,000 nodes 14 → about 4 ms | met | 9.7 → 1.5 on this machine |
| Pan under 16 ms with 10,000 nodes in view | **met without culling, not met with it** | 3.7 and 39 to 42 ms. What is left is the list of edges in view, which changes with every step; request `WP-424-edges-of-a-layer`, 9 ms with it |
| Clearly less memory | met | a quarter to a third |
| Back in slices of eight or so, without a gap or a jump | met in view | `node-pictures.spec.ts`; the others in larger slices, see above |
| Size and handles are not measured again | **not met** | the measurer reads each new element. The size keeps its identity; handles are written again, less than 0.1 units off. Request `WP-424-known-handles` |
| Focused, dragged and edited nodes keep their element | met | `node-pictures.spec.ts`, `node-pictures.browser.spec.ts`, `e2e/examples/renderer-canvas.spec.ts` |
| Off by default, nothing changes without it, nothing on the server | met | `node-pictures.spec.ts`, `pages.spec.ts` |
| The guides say what ends below the zoom | met | `renderer-canvas.md`, "Small nodes as pictures" |

## What is slower

- **The first draw with culling is done later**: at 10,000 nodes after 2.5 to 2.7 s instead of 1.6 to 1.7, at 30,000 after 6.9 instead of 4.4. The diagram is there as early as before, with elements; the pictures replace them after that. For WebGL with 30,000 and no culling it is 5.9 instead of 3.2.
- **All nodes back without culling**: one frame of 0.2 s before, ten seconds in the background now, with frames of 27 ms.

## What behaves differently with pictures

A press on a picture moves the viewport: it cannot be clicked, dragged or connected. Screen readers, `Tab` and the search of the browser do not find it. State inside a node that is not in the data is lost. An export of the whole diagram lacks the pictures (request `WP-424-export-of-pictures`). More than 100 selected nodes are pictures. Selecting with the rectangle, moving a selection by its box, deleting with a key and the viewport work as before. A flow whose edges are all SVG has no canvas, so its nodes stay elements.

## Sizes

| Entry | Bytes | Limit |
|---|---|---|
| `primitives` | 61,456 | 61,500. The filter costs 31, measured before the merges |
| `renderers-canvas` | 11,178 | 12,000, raised from 10,000: making and dropping the pictures, bringing back in slices, and painting them |
| `renderers-webgl` | 8,654 | 16,000 |

## What I found on the way

A server suite that serves an old `dist/ssr-fixture` fails for new pages only, and passes the others with old code. My first run did so, 9 failed. The run below has both builds made from the commit.

## Open requests

`WP-424-rendered-nodes`, `WP-424-edges-of-a-layer`, `WP-424-known-handles`, `WP-424-export-of-pictures`, `WP-424-names`.

## Gates

All on `82b1011`, the last commit with code; after it comes only this report. All passed:

- `typecheck`; eslint and prettier for my files; `build:libs`, `api:check`, `size` (on the same files, before the merge was committed);
- `node tools/build/test.mjs` with `extensions`, `primitives` and `rest` (kernel, kit and the others), in jsdom and in Chromium. Coverage of `packages/renderers`: 99.2 % of the statements and 92.2 % of the branches;
- the tests of the two examples, `test:styles`, the tests of the documentation;
- `e2e/examples`, `renderer-canvas` and `renderer-webgl`, in Chromium, Firefox and WebKit;
- `e2e/ssr`, `examples`, `server-guard` and `requests`, for all pages.

`check-ownership.mjs` names the files of WP-421 and WP-422 that the brief gives me, the contract with its test, and the budget. Not run: `pnpm verify`, by order.
