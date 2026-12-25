# WP-312, last points before the official runs

Branch: `wp/312-last-points` from `2a47dc5` · Agent: agent-312 · 2026-12-25 · Not the report of the work package, which is `WP-312.md`

No library changed, so there is no changeset. All measurements: production builds, headless Chromium, a machine kept free of other builds and tests.

## 1. What each feature costs (US-312-07): met

`docs/guides/performance.md` has the table: 16 rows with bytes, first render, drag step and pan step at 1,000 nodes, medians of 7 rounds in turns. `node e2e/bench/run.mjs --features` measures it again. It has a page of its own (`apps/bench/src/features`), so the bundle that is compared with React Flow is the one of before. `features.spec.ts` runs every row with 400 nodes, and `build:apps` builds the page.

Left out or weaker than it looks:

- `wlHistory` is measured during a drag, not with a long history. The lasso is switched on and not in use. A node that is a picture cannot be dragged.
- WebGL ran on a software renderer. The table has the main thread only, and the guide says so.
- Animated edges: 0.8 s of main thread per second with all 1,000 edges animated, painted in software.

## 2. The gate (US-312-06): built, not yet seen in CI

- `node e2e/bench/run.mjs --gate` takes 12 minutes here, so it is no part of `pnpm verify`. The CI job `bench` runs it and blocks.
- **Limit: the ratio measured last and 10 %.** What is over it is measured again with 7 rounds, and fails if it still is. From about 1,300 single pages of earlier runs, simulated: a run in which nothing got slower fails in 0.03 %, against 15 % without the second measurement. A scenario that got 15 % slower is found in 94 %, one that got 10 % slower only in 21 %.
- Two real runs passed. In the first one, zoom at 1,000 was over (1.05) and passed when repeated (0.99).
- The goal of 1.00 stays in `budgets.json` and is reported beside the limit. It was met in 22 and in 21 of 27. **Not met:** first render (1.25 and 1.18), replace all at 1,000 (1.11), marquee at 1,000 (1.04), zoom at 5,000 (1.02). `update-data` at 5,000 is on the line (0.97 and 1.02).
- The numbers in the file are the mean of these two runs. After the official runs: `node e2e/bench/compare.mjs <run-1> <run-2> --set-limits`.
- The ratios of a CI runner are not known. If the first run there fails, compare its artifact with these before you change a limit.
- What a destroyed flow leaves was 3,762 and 3,135 bytes, and the limit was 4,096 before. That is close. It falls with more flows: 323 bytes per flow after 800, with no node and no listener. So it is no leak, but this limit may be the first to fail for nothing.

## 3. Notes and pitfalls

| Line of the brief | Result |
|---|---|
| Lasso over 5,000 nodes, US-412-01 | **not met**, about 410 ms in the handler of the release for all 5,000, then a frame of 80 ms; 30 to 39 ms with six nodes in the lasso. The marquee: 42 to 47 ms. A cheaper way to find the edges saves about 50 ms (`WP-312-lasso-lookup.md`). The rest is the write and the render of everything, and the focus of the box |
| Moving all 5,000 nodes at once, US-404-04 | **not met**, 221 ms in one go and 243 ms per step of `animateNodes`, 76 and 99 ms of it script. With `onlyRenderVisibleElements`: 247 and 272 ms with all in view, 40 and 29 ms close up. React Flow needs about twice as long for the same animation (scenario `animate`: 0.42 to 0.53) |
| Routing the edges of a dragged node at 5,000 | **not settled**: 17 ms of script per step, 95 % under 22.4 ms, with all edges routed and all in view. With `onlyRenderVisibleElements` close up 5.6 and 11 ms. The numbers of WP-405 were 8 to 9 and 17 to 19 ms on another graph, for the routing alone, so they cannot be compared |
| `elementFromPoint` while connecting at 10,000 | 29 ms per step (95 %: 32), of 46 ms in all. React Flow takes 86 ms for the step. Left as it is: upstream asks the same, and asking the index first would miss handles whose hit area is larger than their box |
| `GridIndex` sorted by number | settled, no change. A prototype is 1 to 3 µs faster per query of a view and no faster for the pointer |
| Canvas specs in Firefox and WebKit | settled: **the specs are at fault.** Now it is 1 in Firefox and 16 in WebKit. `WP-312-canvas-specs-in-every-browser.md` has the fix |
| Heap | settled: 0.75 and 0.68 of React Flow after the first render |
| First render, replace all, marquee; the router; `animateNodes` | settled in ADR-0032 and the two reports before |

## 4. Evidence

| Story | Evidence |
|---|---|
| US-312-01, a drag runs one node and its edges | `drag-page.spec.ts`: "are the ones of the dragged node and its edges, among ten thousand"; `edges.browser.spec.ts`: "run only the edges of the one that moves" |
| US-312-01, new data among 10,000 runs one view | new, `node-context.spec.ts`: "runs one view of ten thousand for new data, from the array and from the flow" |
| US-312-04 | scenario `leak`: 100 flows, garbage collection, limits for bytes, nodes and listeners. It is in the gate now |
| US-312-05, a budget per entry point | `tools/build/size.mjs`, as before |
| US-312-05, primitives only | new: the size gate bundles an application of the primitives (76,725 B, limit 80,000) and fails when anything of the kit is in it |
| US-312-05, an import that is not used | new: every other entry point is imported and not used, and the application has to stay the same byte for byte |

I broke the built packages on purpose in three ways (the kit in the primitives, the minimap in the kit, a side effect in an extension). Each fails the size gate.

## 5. The 1 to 4 % at 5,000 nodes: noise

With 12 rounds it was there again: `drag-one` 1.02, `update-data` 1.07. Then I measured each build beside a copy of itself, 14 rounds in turns. **The old build against its own copy: 1.04 and 1.06. The new one against the old one: 1.03 and 1.01.** So the comparison itself is no better than that at 5,000 nodes. Script, layout and paint are the same in the trace, and after 20 more steps on the page the new build was the faster one (0.97).

This matters for the official runs: two of them within 5 % is not sure at 5,000 nodes. The two gate runs, with 3 rounds, differed by more than 5 % in 12 of 52 numbers.

## 6. The official runs

`node e2e/bench/official.mjs <commit>` wants that commit and a clean tree, builds once, measures twice, and writes `comparison.md` with every number of both, what differs by more than 5 % marked, and the table against React Flow. I tried it with `--quick` on `1061bb3`: two runs of 5 minutes, 9 of 38 frame times more than 5 % apart (3 rounds only), the largest 8.5 %.

**The real thing takes about 2 hours and 25 minutes.** One round of everything, with the latency, took 10 minutes. A run has 7 rounds, so 70 minutes, twice, and the build. Nothing else may run meanwhile.

## Also

- `tools/build/slots.mjs`: on Windows, taking a slot that is just being given back threw an error and ended the job that waited. It now counts as taken.
- For the integrator: `plan/icr/WP-312-canvas-specs-in-every-browser.md` and `plan/icr/WP-312-lasso-lookup.md`, both for `packages/`, which is not mine.

## Gates

On `7135e02`: plan, generated files, ownership, format, lint, type check, tests of the slots and of the documentation, size, `node-context.spec.ts`. The build of the documentation failed there, on a link in the guide; it passes on `e2cb97c`, which has the fix. On the last commit: the whole bench suite in Chromium with 4 workers (80), lint and format of what changed after `7135e02`, plan and ownership.

Not run: the full `pnpm verify`, the CI job itself, the official runs, and the bench suite in Firefox and WebKit.
