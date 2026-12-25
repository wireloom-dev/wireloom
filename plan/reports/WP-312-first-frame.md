# WP-312, second part: new nodes in the first frame

Branch: `wp/312-first-frame` · Agent: agent-312 · 2026-12-25 · Not the report of the work package, which is `WP-312.md`

## What was wrong

`DefaultFlowMeasurer` waited for a frame before it measured, also for a node that was just made. So the browser drew one frame with every node hidden, in the viewport from before `fitView`, and a frame without the edges.

Now an element that is new is measured in a render hook of the tick that makes it, all of them in one pass, and Angular renders the result in the same tick. A new size and `request()` still wait for a frame. An application that adds the next node as soon as it hears the size of the last one gets three such passes in one tick, then the rest waits for a frame. Without this limit Angular stops after ten renders with NG0103; the browser spec found it.

## Click until the nodes are seen

Milliseconds, median of 12 (Chromium) or 10 cold pages, frame rate of a screen, nodes without a size, `main` and the branch in turns. In brackets the share of React Flow.

| | Nodes | React Flow | Before | After | Hidden frames before, after, React Flow |
|---|---|---|---|---|---|
| Chromium | 30 | 29 | 58 (2.00) | 57 (1.99) | 2, 0, 0 |
| | 300 | 97 | 153 (1.58) | 150 (1.55) | 2, 0, 0 |
| | 1,000 | 242 | 337 (1.39) | 331 (1.37) | 2, 0, 0 |
| Firefox | 30 | 35 | 75 (2.14) | 60 (1.72) | 1, 0, 0 |
| | 300 | 163 | 267 (1.64) | 256 (1.57) | 1, 0, 0 |
| | 1,000 | 471 | 642 (1.36) | 619 (1.31) | 1, 0, 0 |
| WebKit | 30 | 67 | 130 (1.94) | 100 (1.49) | 2, 0, 0 |
| | 300 | 162 | 275 (1.69) | 243 (1.50) | 2, 0, 0 |
| | 1,000 | 399 | 574 (1.44) | 530 (1.33) | 2, 0, 0 |

**Not met: as fast as React Flow.** What remains, in Chromium:

- **Up to one frame, about 14 ms, before anything of ours runs.** React renders in the click. Angular waits for a timer or a frame, and Chromium holds timers back after a click. With `ApplicationRef.tick()` in the handler the three sizes take 43, 138 and 318 ms, and putting 30 other nodes into an open flow takes 16 ms against 20 of React Flow. A library cannot do that for the application; the guide says it.
- **The work of the first render,** the same as in ADR-0032: views, dependency injection and signals of Angular, spread thinly. With 30 nodes the browser reads and compiles 22 ms of code (React Flow: 15). Measuring is 7 ms of 73 in the profile and is needed, by React Flow too.

Replacing all nodes takes as long as before (Chromium 31, 110, 269 ms; React Flow 20, 71, 223). It never had a hidden frame: a node that loses its handles was measured at once already.

**One case shows its nodes later.** A flow that is mounted again with nodes that keep their `measured` size drew them first, and the edges two frames later. Now both come together, as in React Flow: at 1,000 nodes after 217 ms, where the nodes came after 163 and the edges after 233.

## Benchmark

`first-render` and `replace-all` are measured once more with the frame rate of a screen, at 30, 300 and 1,000 nodes, three pages per round. The report has them under "Until new nodes are seen", with the hidden frames. The other numbers mean what they meant. This one looks at the page after React Flow has measured its nodes, the others a frame later for React Flow; `recorder.ts` says why.

Processor time against `main`, in turns, 9 rounds at 1,000 nodes and 5 at 5,000:

- `first-render` 0.99 and 0.97, `replace-all` 1.01 and 1.00. It is the same work. The others at 1,000: 0.98 to 1.02.
- At 5,000: 1.01 to 1.04. I repeated the two highest with 12 rounds: `drag-one` 1.03, `update-data` 1.03, 1 to 2 ms per step. The script time and the DOM are the same, and in a trace no part of the browser's work differs by more than 0.5 ms. I did not find the cause. The benchmark takes 5 % for noise.

## Tests

- `first-frame.browser.spec.ts` (kit, Chromium): one and 20 new flows with an initial `fitView`, 200 nodes, a node added later, a closed tab, 40 nodes that follow one another. The first four fail on `main`.
- `e2e/bench/first-frame.spec.ts` (three browsers): every frame of a first mount and of a replacement, with a known viewport and with `fitView`; React Flow passes it too. All six of ours fail on `main`.
- **Two specs of the measurer assumed the frame** and are right in expecting none: "measures a thousand new nodes in one pass" looked for the frame it asked for, and "writes the size of the container once it is measured" for no size before the clock moved. No other spec of the repository depended on it.
- The order of the first events is the one of before: `(nodeChanges)`, `(nodesInitialized)`, `(moveStart)`, `(move)`, `(moveEnd)`, `(init)`. React Flow, too, tells `onInit` last.
- Sizes: `primitives` 61,446 B (`main` 61,483, limit 61,500), `application` 89,966 B (89,984, limit 90,000).

## Gates

On `1769824`, `main` at `83693f5`: type check, lint, cycles, format, all specs, coverage, styles, docs, contracts, kernel, API, size, upstream, plan, ownership, applications. In three browsers: ssr 1,806, a11y 369, conformance 257, parity, examples 853 and 63, bench 66.

- WebKit failed once in the examples (it closed itself) and once in the bench suite (it stopped its frames before the click). Both pass when repeated. `nodes.spec.ts` 50 times in WebKit: 895 passed, 6 failed, all six because WebKit closed itself before the page opened. The arrow key test passed every time.
- The examples and the conformance suite ran with 10 workers, their default here, and not with the four I may use.
- For the integrator: `plan/icr/WP-312-first-size.md`, a line of a guide that belongs to WP-320.
