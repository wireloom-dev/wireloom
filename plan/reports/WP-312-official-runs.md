# WP-312, the official runs of 1.0.0-rc.0

Branch: `wp/312-official-runs` from `0d44a378` · 2026-12-25 · Not the report of the work package, which is `WP-312.md`

`node e2e/bench/official.mjs 0d44a37839ca`: one build, measured twice, 7 rounds and 71 minutes each, on a machine left alone. Intel i9-10900KF, Windows, Chromium 158.0.8127.18, Angular 22.3.4, `@xyflow/react` 13.0.3, React 19.3.1. Every number of both runs is in [WP-312-official-runs-comparison.md](WP-312-official-runs-comparison.md).

## 1. Do the two runs agree?

US-302 asks for less than 5 percent between two runs. **For the frame time, which the limits use, it is met by every number of this library, and by all but one of React Flow** (marquee at 100 nodes, 5.6 %). The median difference is 0.7 %.

It is **not met** by the time to paint (6 of 112 apart by more) and its 95th percentile (34 of 112). The largest is React Flow, connect at 10,000 nodes: 18.1 and 49.4 ms. Do not quote that ratio.

## 2. The goal of D14, no slower than React Flow at 1,000 and 5,000 nodes

By the mean of the two runs, 22 of the 27 ratios in `budgets.json` meet it. **Not met:**

| Scenario | Nodes | Number | Wireloom / React Flow | Before |
|---|---|---|---|---|
| First render | 1,000 | time to paint | 1.28 | 1.25 |
| First render | 5,000 | time to paint | 1.14 | 1.18 |
| Replace all | 1,000 | frame | 1.15 | 1.11 |
| Zoom | 5,000 | frame | 1.02 | 1.02 |
| Marquee | 1,000 | frame | 1.01 | 1.04 |

"Before" is the mean of two gate runs of 3 rounds. The last two rows are within what two runs differ.

No limit covers these, and React Flow is ahead in them:

- **Connect, time to paint:** 2.01 at 1,000 nodes (4.8 against 2.4 ms) and 2.21 at 5,000 (21 against 10 ms). The frame time is 0.61 and 0.53, and that is what the limit looks at. The brief notes that the time to paint starts at the listener and leaves out what the browser did before, so the two numbers do not measure the same span. Which one a person notices is not settled.
- **Small flows:** the first render of 100 nodes is 1.45 in time to paint (72 against 49 ms), and replacing them 1.30 in frame time.

A destroyed flow leaves 3,690 and 3,672 bytes, with a limit of 4,096, and no node or listener.

## 3. The new limits

`compare.mjs <run-1> <run-2> --set-limits` wrote the means into `budgets.json`. Nothing else in the file changed: the goal is 1.00 and the margin 10 percent, as before.

**14 limits are looser, 11 tighter, 2 the same.** The largest steps up are connect at 1,000 (0.566 to 0.613), update-data at 1,000 (0.842 to 0.895) and drag-one at 1,000 (0.799 to 0.843). The old numbers came from 3 rounds, these from 14, and both runs were within every old limit. That no scenario got slower was not tested: it would take the old commit and this one, measured in turns.

Against the two runs of the CI job `bench`, which have 3 rounds on machines of GitHub:

| Run | Old limits | New limits |
|---|---|---|
| [51850309528](https://github.com/wireloom-dev/wireloom/actions/runs/51850309528), `afd7675f` | failed: drag-one at 5,000 (0.728, limit 0.722), animate at 5,000 (0.527, limit 0.524) | would pass (0.737 and 0.538) |
| [51859498585](https://github.com/wireloom-dev/wireloom/actions/runs/51859498585), `0d44a378` | passed | would pass |

**It is close in places.** Animate at 1,000 was 0.492 in the second run, and its new limit is 0.494. The gate measures again before it fails, but it can still fail there for nothing. The ratios of GitHub's machines differ from the ones here (the first render is 1.15 there and 1.28 here), so numbers taken there would fit that job better. Two runs are too few for that.

## Not done

- `plan/manifest/wave-6-hardening.mjs` still says that the final numbers of WP-302 are to be taken. Only the integrator changes the manifest.
- The two raw reports (`.json`) are not in the repository. They are in `dist/bench-official/0d44a37839ca` of the main checkout, on the machine that measured.
