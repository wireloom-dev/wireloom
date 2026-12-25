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

Chromium with a graphics card, i9-10900KF and RTX 3080, window of 1200 × 800, through `quiet.mjs`, before and after in turns. **All numbers are capped**: 14 of 20 threads, low priority. Milliseconds a step, the median. "Before" is `5f55259` **with its own `levelOfDetail`**, which hid the elements and left them in the page. It is not a flow without the option, which is much slower; those numbers are in the second part. "After" was measured before `land/batch-12` was merged, and not again after it. 10,000 nodes with culling: two rounds, both given. Everything else at 10,000 and 30,000: one round. "Culling" is `onlyRenderVisibleElements`. The limit is a zoom of 0.3.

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
| Pan under 16 ms with 10,000 nodes in view | met, with culling only since the second part below | 3.7 without culling and 9.3 with it, 39 to 42 before the second part |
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

A press on a picture moves the viewport: it cannot be clicked, dragged or connected. Screen readers, `Tab` and the search of the browser do not find it. State inside a node that is not in the data is lost. An export of the whole diagram brings the elements back, since the second part below. More than 100 selected nodes are pictures. Selecting with the rectangle, moving a selection by its box, deleting with a key and the viewport work as before. A flow whose edges are all SVG has no canvas, so its nodes stay elements.

## Sizes

| Entry | Bytes | Limit |
|---|---|---|
| `primitives` | 61,456 | 61,500. The filter costs 31, measured before the merges |
| `renderers-canvas` | 11,178 | 12,000, raised from 10,000: making and dropping the pictures, bringing back in slices, and painting them |
| `renderers-webgl` | 8,654 | 16,000 |

## What I found on the way

A server suite that serves an old `dist/ssr-fixture` fails for new pages only, and passes the others with old code. My first run did so, 9 failed. The run below has both builds made from the commit.

## Open requests

`WP-424-known-handles`, which waits for WP-312, and `WP-424-export-of-canvas-edges`, new with the second part.

## Gates

For the first part, all on `82b1011`, its last commit with code. All passed:

- `typecheck`; eslint and prettier for my files; `build:libs`, `api:check`, `size` (on the same files, before the merge was committed);
- `node tools/build/test.mjs` with `extensions`, `primitives` and `rest` (kernel, kit and the others), in jsdom and in Chromium. Coverage of `packages/renderers`: 99.2 % of the statements and 92.2 % of the branches;
- the tests of the two examples, `test:styles`, the tests of the documentation;
- `e2e/examples`, `renderer-canvas` and `renderer-webgl`, in Chromium, Firefox and WebKit;
- `e2e/ssr`, `examples`, `server-guard` and `requests`, for all pages.

`check-ownership.mjs` names the files of WP-421 and WP-422 that the brief gives me, the contract with its test, and the budget. Not run: `pnpm verify`, by order.

## Second part: edges of a layer, and exports

Two of the requests, built after the first part was accepted.

**Edges of a layer** (`WP-424-edges-of-a-layer`, `packages/core/src/lib/edges/edge-renderer.ts`). The first try made moving a node slower, because the list for the layer was searched and looked through again with every move. Now it stays until an edge in view is missing from it. The request has the profile and the reasons.

10,000 nodes in view with pictures and culling, five rounds in turns, capped as above, median in ms and in brackets the lowest and highest round:

| | Pictures alone | With this change |
|---|---|---|
| Pan, canvas | 39.0 (38.2 to 40.0) | **9.3** (9.0 to 9.7) |
| Pan, WebGL | 41.3 (40.5 to 42.3) | **7.8** (7.5 to 8.1) |
| Move a node, canvas | 9.3 (9.2 to 9.5) | 9.5 (9.1 to 9.8) |
| Move a node, WebGL | 7.7 (7.5 to 8.0) | 7.9 (7.6 to 8.1) |
| Zoom, canvas | 8.8 (8.7 to 9.1) | 9.2 (8.9 to 9.4) |
| Zoom, WebGL | 7.2 (7.0 to 7.5) | 7.6 (7.3 to 7.7) |

- The move is as fast within what one round differs from the next. The median is still 0.1 to 0.2 ms higher in both series I made, so there may be a small cost left.
- The zoom is 0.4 ms slower.
- 30,000 nodes, one round: pan 128 → 31, move 30 → 32, zoom 29 → 30. In two earlier series the move was 0 to 1 ms faster.
- 10,000 nodes with a canvas and without `levelOfDetail`, one round: pan 120 → 108, move 79 → 80.
- 100,000 nodes at a zoom of 0.25, two rounds: drag 5.8 → 5.9, pan 6.8 → 6.7. A flight, where each step shows another part: median 24.8 → 22.4, but the slowest twentieth 34 → 55, because the list is made anew less often and for more edges.
- 100,000 nodes at a zoom of 1: no difference beyond one round, except the flight, 3.4 → 3.7.

The elements in SVG are the same: `visibleEdgeIds` decides them as before. Without a layer nothing new runs.

**Exports** (`WP-424-export-of-pictures`, `packages/plugins/export/wl-export.ts`). An export of the whole diagram puts `nodeFilter` aside with `onlyRenderVisibleElements` and puts it back when the last export ends, also after a failure. The canvas takes its pictures away meanwhile. A test with the real canvas and the real export together passed, and is not in the repository: the renderers may not import the plugins. Each side has tests of its own.

I found that an export lacks the edges a canvas draws outside of what is on the screen, and has done so since there is a canvas. New request `WP-424-export-of-canvas-edges`, and a sentence in the guide.

**Numbers of the guides.** The table in `renderer-canvas.md` and a sentence in `renderer-webgl.md` had the "before" of the first part, which is the old level of detail. A reader takes it for a flow without the option, so they were wrong. A control run on `5f55259` shows that nothing became slower: a pan at 10,000 takes 13.2 ms with the old option and 72.2 without it. The guides now have these, on `b359909` (with WP-312), three rounds, median:

| All nodes in view | Pan without the option | with it | Heap MB without | with it |
|---|---|---|---|---|
| 10,000, canvas | 72 | 4.4 | 142 | 39 |
| 10,000, canvas, culling | 102 | 9.2 | 160 | 55 |
| 30,000, canvas | 238 | 10 | 416 | 106 |
| 30,000, canvas, culling | 410 | 30 | 468 | 154 |
| 10,000, WebGL, culling | 98 | 8.0 | 160 | 55 |
| 30,000, WebGL | 236 | 6.6 | 415 | 106 |

### Sizes

On `b359909`: `application` 89,984 of 90,000, `primitives` 61,483 of 61,500, `core` 15,240 of 25,000, `renderers-canvas` 11,192 of 12,000, `renderers-webgl` 8,654 of 16,000, `plugins-export` 7,997 of 8,000. The export was 43 bytes over at first; I made its code shorter and left the limit alone. `application` and the export have no room for anything more.

### Gates

On `b359909`, the last commit with code, which has `land/batch-12` up to `de128a8`. After it come only guides, a changeset and this report. All passed:

- `typecheck`; eslint and prettier for my files; `build:libs`, `api:check` (no change of the public API), `size`;
- `test.mjs` with `extensions` (1,438 and 191), `primitives` (1,607 and 78), `rest` (1,166, 396, 93, 205) and `coverage`, all 88 directories. `core/edges` 99.7 % of the lines and 96.5 % of the branches, `plugins/export` 99.3 and 91.9, `renderers/canvas` 99.9 and 92.8;
- `test:styles`, the tests of the documentation, the tests of the two examples;
- `e2e/examples`: `renderer-canvas` and `renderer-webgl` 42, `export` 16 with 2 skipped, which run in Chromium only by design, in three browsers;
- `e2e/ssr`: `examples`, `server-guard`, `requests`, 327.

`check-ownership.mjs` **fails**: it compares with `main` as it was, so it names the files of the batch, and of mine the edge renderer and the export, which this task allowed. The files I changed against the batch are only those of the two requests and the guides. Not run: `pnpm verify`, by order.

The speed after the merge, 10,000 nodes with pictures and culling, three and four rounds: pan 37.7 → 9.3 on the canvas and 40.6 → 8.0 with WebGL, move 9.5 → 9.4 and 7.9 → 8.1.
