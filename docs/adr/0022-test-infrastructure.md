# ADR-0022: Test layers, what the upstream suite assumes, and the flake policy

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-013, new

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

- **Hydration tests** run against a development build served by `e2e/ssr` on its own port, with the helper `e2e/ssr/expect-hydrates.ts` (written by WP-001 from the spike).
- **Held keys** are tracked from `keydown` and `keyup`, as WP-016 found too. The modifier flags of a pointer event are not read for them.
- **The viewport** is written to the element in the handler, synchronously. This is part of the contract `ViewportState`.
- **Quarantine.** The file is created by the integrator with its first entry. Until then no test is quarantined.

## Context

`spikes/013-test-infra` proves the four layers end to end. `node spikes/013-test-infra/run.mjs` runs them; `E2E_BROWSERS` selects the browsers of the two Playwright layers.

| Layer | How it runs | Proof that it can fail |
|---|---|---|
| Component, real Chromium | `ng test <project> --browsers=chromium`; mouse and wheel through `userEvent`, touch through `cdp()` `Input.dispatchTouchEvent` | asserts `isTrusted` |
| Upstream suite | `upstream/tests/playwright/e2e/pane.spec.ts` as vendored by WP-004, `FRAMEWORK=angular`, hand-written page | it failed until held keys were tracked |
| Hydration | `expectHydrates(page, url)` in `hydration/expect-hydrates.ts` | damaged server HTML (NG0500), `ngSkipHydration` (identity), client-only page |
| Types | `expectTypeOf` in `*.test-d.ts`, checked by `tsc` | `@ts-expect-error` lines |

## Decision

1. **Keep the layers of `docs/standards/testing.md`.** Nothing new is needed: no dependency, no custom Vitest browser command.
2. **Hydration assertions run against a development build.** A production build does not validate the DOM, so a mismatch logs nothing. The helper reads console arguments, not `message.text()`, which is only "Error" in Firefox. It captures elements at the `interactive` ready state, before module scripts run. It belongs next to `e2e/ssr` (WP-301 or WP-004).
3. **The pages the upstream suite visits are client-rendered** (`RenderMode.Client`). The suite acts as soon as an edge is visible, which on a server-rendered page is before anything listens.
4. **The viewport transform is written synchronously with the input**, as React Flow does from a store subscriber. This is a margin of safety, not a measured need: see "Reading immediately".
5. **Flake policy** and **CI settings** as below.

### What the shared suite assumes

From all specs at `510a0c407862`; the first nine rows were exercised by the spike.

| Area | Assumption |
|---|---|
| Classes | `<FRAMEWORK>-flow`, `__pane`, `__viewport`, `__node`, `__edge`, `__edge-path`, `__handle`, `__selection`, `__nodesselection`, `__connection`, `__connectionline`, `__node-toolbar`; `[id^="angular-flow__aria-live"]` |
| More classes | handles `.source` / `.target`; `.selected`, `.animated`, `.dark`, `.custom-drag-handle`; the pane gets `selection` while Shift is held |
| Routes | `/tests/generic/{pane,nodes,edges,node-toolbar,viewport}/<name>`, `/examples/{backgrounds,color-mode,measurement-race}` |
| Ids | `data-id` on nodes and edges, unique across both (the value on a handle must differ from both); `data-nodeid` on handles; generated edge ids `xy-edge__<source>-<target>` |
| Viewport size | the Playwright desktop devices, 1280 x 720, flow filling the page; tests move to `(0,0)` and `(2000,2000)`. `parent-extent-autopan` sets 800 x 600 |
| Transform | inline `style.transform` of the viewport, `translate(Xpx,Ypx) scale(Z)`. `getTransform` takes the first three runs of `[\d.]`: **a minus sign is lost** and exponent notation breaks it |
| Zoom | a wheel of 5000 reaches exactly `minZoom` / `maxZoom` |
| Visibility | `waitForSelector('[data-id="first-edge"]')` needs a non-empty box; the page must be interactive by then |
| Keys | modifiers are **held state from keyboard events**: CDP touch carries no `shiftKey` (matches WP-016's key set) |
| Test ids | `getByTestId`: `check-intersections`, `colormode-select`, `force-colormode-select`, `connection-events`, `connections`, `data-renders`, `intersection-result`, `measurement-races`, `measurement-status`, `node-data`, `nodes-data`, `source-node-data` |
| Buttons and status | by accessible name (`fit view`, `zoom to`, `Toggle hidden`, ...) and `role="status"` |
| Attributes and CSS | `patternTransform="translate(-10,-10)"`, `marker-start="url('#1__type=arrowclosed')"`, ids `#pattern-flow-a0`, `data-theme` on `html`; computed `visibility`, `z-index` of the edge `svg`, node `transform` as a matrix |
| React only | specs guarded by `FRAMEWORK !== 'react'` use literal `react-flow__*`; one Svelte branch uses `.svelte-flow__selection` |
| Input | real mouse, wheel and keyboard; touch over CDP, Chromium only |

**Reading immediately.** The specs read the transform right after `mouse.wheel` or `mouse.move`, with no wait. With the style written in the handler and with a zoneless template binding (`VIEWPORT_WRITE=binding`), repeated runs passed alike (Chromium 120 of 120 each way; Firefox and WebKit 100 run in binding mode without a failure). Change detection has so far won the race against Playwright's next round trip. Nothing guarantees it on a slower machine.

### Time and parallelism

Windows 11, 20 logical processors, repository on an SSD.

| Layer | Wall clock |
|---|---|
| Type tests | 2 to 4 s |
| Component tests (3 tests) | 6 to 9 s; 20 s with a cold cache |
| Build of the test application | 4 to 6 s |
| Upstream spec and hydration, Chromium | 8 s |
| Upstream spec and hydration, three browsers (44 run, 4 skipped) | 43 to 47 s |
| `pnpm verify` (Chromium end to end) | 64 s |

The three-browser Playwright layer by `--workers`: 1: 93 s · 2: 55 s · 4: 51 s · 8: 43 s.

To stay under 15 minutes in CI: Playwright's default workers (half the cores) and `fullyParallel`, component tests in Chromium only, one job per operating system. **Estimate, not measured:** the whole suite is about 80 tests, so about 250 runs on three browsers, 4 to 8 minutes with two workers. If an OS job passes 10 minutes, shard by browser (`--project`) before anything else.

### Flake policy

- **Retries.** Playwright: 1 in CI, 0 locally (as `tools/build/playwright.base.ts`). Vitest: none.
- **Tracing.** `retain-on-failure`; CI uploads `test-results/`.
- **Quarantine.** Integrator only. Own tests and upstream tests alike are listed by full title, with date and reason, in an integrator-owned file (proposed `e2e/quarantine.txt`); the blocking job runs `--grep-invert` over it and a reporting job runs the listed ones. No `skip` in the source, and vendored specs are never edited. An entry is fixed before the next merge to its area; the trigger stays "needed a retry twice in a week".
- **Seen in the spike.**
  - WebKit on Windows can die while launching (exit `0xC0000005`), three times in some hundreds of test runs. A retry covers it.
  - `autoPanOnNodeDrag` only asserts that the viewport differs after panning one way and then the other. With equal speeds the two can cancel exactly (seen once on WebKit). The kit has upstream's speeds, so the parity job can hit it; the spike's page uses unequal ones.

## Consequences

- One command reproduces every layer; the spike is a template for `e2e/parity` and `e2e/ssr`.
- Vendored specs must stay out of `tsc` programs: `utils.ts` does not compile under this repository's strict settings. `upstream/` is outside every program today.
- `spikes/013-test-infra/toy/*.browser.spec.ts` needs a browser: a `ng test spike` without `--include` would run it in jsdom.
- Linux and hosted CI are not verified yet.

## Alternatives considered

- **Custom Vitest browser commands for input**: more setup; `userEvent` and `cdp()` cover all three inputs.
- **Vitest type-check mode**: a second runner for what `tsc` already does in `pnpm typecheck`.
- **Hydration checks in jsdom**: no parser, so element identity across a real load cannot be observed.
- **Another upstream spec**: smaller ones exercise neither immediate reads, touch nor the transform format.
