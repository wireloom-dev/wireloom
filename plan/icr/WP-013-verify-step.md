# WP-013: run the test-infrastructure spike from `pnpm verify`

Status: declined
Requested by: agent-013 on 2026-12-23
Blocks: US-013-01, last criterion ("all four layers run from `pnpm verify`, locally and in CI, on Windows and Linux")

## Need
`tools/build/verify.mjs` is a shared path, and no existing step picks up anything under `spikes/`.

## Smallest change that would work
In `tools/build/verify.mjs`, a last stage of its own (it builds into the spike directory and uses port `port(4313)`, a port of its own in every worktree):

```js
  [['test layers (spike 013)', 'node spikes/013-test-infra/run.mjs']],
```

CI needs nothing else: it already runs `verify` on Ubuntu and Windows with the three browsers installed and `E2E_BROWSERS` set, which `run.mjs` honours. About 45 s on a 20-thread Windows machine.

## Alternatives considered
Do nothing: the product layers already run from `verify` (type check, `test-browser` targets, `e2e`), but the upstream spec and the hydration helper then run only by hand until WP-004 and the parity harness install them.

## Meanwhile
`node spikes/013-test-infra/run.mjs` runs the four layers. Nothing else waits.

## Outcome
Declined 2026-12-23: a spike in `verify` would double its time for every agent. The product already runs the component, browser and hydration layers there; the upstream spec layer joins with the parity harness (WP-003), which has to show all four in `verify`. Until then the last criterion of US-013-01 is open.
