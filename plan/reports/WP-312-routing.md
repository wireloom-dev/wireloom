# WP-312, routing: the same ways in less time

Branch: `wp/312-routing` · Agent: agent-312-routing · 2026-12-25

This is not the report of the work package. It answers `plan/icr/WP-423-routing-typed-arrays.md`. `searchLine()` in `packages/routing/src/grid-search.ts` writes to typed arrays that are kept from one search to the next. Directions are the numbers 0 to 3, and the queue is a heap in three typed arrays. No public name changed.

## The ways are the same

The old search is in `grid-search-reference.test-d.ts`, for tests only. `grid-search.spec.ts` compares line and answer, to the last bit and the sign of a zero:

- 4,000 random scenes on a coarse grid, so with walls that touch, ends in walls, ways that are equally short, ends outside of the area. At least 200 of each kind: a line, none, an end closed in.
- the searches for the edges of 300 random graphs, at the three distances the router tries, more than 2,800
- 14 fixed scenes, and the limit of the grid: 249,001 crossings are searched, 251,001 are not
- I broke the code in three ways to see the tests fail: the order of equal costs, the end of the lists, and memory that an inner search shares.

## The shared memory

- **Searches that follow each other:** the lists of a search end where its grid ends. A start outside of the area reads beyond that, and would find what an earlier search has left. The prototype of the request has this fault.
- **Searches inside of each other:** a search takes the memory away while it runs, so an inner one makes its own. Only a getter in the walls could cause that.
- **Size:** memory for more than 80,000 states (40,000 crossings, about 100 nodes in the area of an edge) is not kept. That is 1.04 MB, and the queue had 0.5 MB at most in 3,000 random scenes of up to 98 walls. At the limit of 250,000 crossings it would be 6.5 MB and the queue.
- **Worker:** it loads the module for itself and has memory of its own. `worker-router.spec.ts`: "answers searches of different sizes that come together as the router alone does".

## The measurement

Node, i9-10900KF, capped (14 of 20 threads, low priority), through `quiet.mjs`. Old and new in turns in one process, 25 rounds, median in ms. Results are compared before the timing. "Nodes" is the mean number in the area of an edge.

| Whole routes | Nodes | Old | New | Times as fast |
|---|---|---|---|---|
| 1,000, nothing but the two nodes | 2 | 4.9 | 4.1 | 1.20 |
| 1,000 to a neighbour | 14 | 21.1 | 14.3 | 1.48 |
| 1,000, up to 2 columns and rows away | 18 | 55.9 | 35.4 | 1.58 |
| 1,000, up to 6 away | 35 | 421.7 | 245.1 | 1.72 |
| 200, up to 14 away | 84 | 1446 | 674 | 2.14 |

| One search | 2 walls | 10 | 40 | 100 | 220 |
|---|---|---|---|---|---|
| with a line | 1.41 | 1.52 | 1.67 | 1.78 | 1.17 |
| without one | 1.84 | 1.68 | 1.83 | 2.20 | 2.75 |

Nothing is slower. With 220 walls the memory is made anew each time, which is why the short search there gains least. The prototype of the request is faster where a line is found quickly (about 2.5 times with 2 to 40 walls), equal in long searches, and 1.6 to 1.9 times as fast for the 1,000 routes to a neighbour; these runs were not quiet. It reads what earlier searches have left, keeps all its memory, and writes the grid in another way.

## Size and checks

`routing` is 9,828 of 10,000 B, 9,546 before, and `routing/worker` 583 of 2,000. The 9,985 B in the request are from before the worker got an entry point of its own. So there was space, and this change adds 282 B. The checks ran on `a9100f9`; only this report came after it.

- passed: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm run api:check`, `pnpm run size`, `node tools/build/test.mjs extensions` (1,458 tests in jsdom, 187 in the browser). Coverage of `grid-search.ts` is 100 % of lines and branches, and every directory of the extensions is above its floor.
- passed in Chromium, Firefox and WebKit: `e2e/examples` `routing`, `edges` and `editable-edges` (110, 1 skipped by the suite itself), and the pages with routing in `e2e/ssr` `examples` and `server-guard` (18)
- **fails: the ownership check.** `packages/routing` belongs to WP-405; the integrator gave it to this branch.
- not run: `pnpm verify`, and a measurement in a browser
