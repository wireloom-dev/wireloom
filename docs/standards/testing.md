# Testing standard

Which test goes where, and what "tested" means for a work package. The infrastructure is proven by the WP-013 spike and installed by WP-000.

## Layers

| Layer | Tool | Runs in | Lives in | Use it for |
|---|---|---|---|---|
| Unit | Vitest | jsdom | next to the source, `*.spec.ts` | Store services, pure functions, changeset handling, mode logic |
| Component | Vitest browser mode (Playwright provider) | real Chromium | next to the source, `*.browser.spec.ts` | Anything that depends on layout, pointer, wheel or touch input, measurement, SVG |
| Type | `expectTypeOf` | type checker | `*.test-d.ts` | Generic inference of node and edge types through inputs, templates and inject functions |
| Parity e2e | Playwright | Chromium, Firefox, WebKit | `upstream/tests` (vendored, unmodified), configured in `e2e/parity` | Behavioural parity with xyflow |
| SSR e2e | Playwright | server + browser | `e2e/ssr` against `apps/ssr-fixture` | Server HTML, hydration, event replay |
| Accessibility e2e | Playwright + axe-core | browser | `e2e/a11y` | Automated rules, keyboard walkthroughs, announcements |
| Performance | Playwright tracing | Chromium | `e2e/bench` against `apps/bench` | Budgets relative to React Flow |

Choose the lowest layer that can observe the behaviour. jsdom has no layout: a test that needs an element's size, a real drag or an SVG path length is a component test.

## Rules

- **Test behaviour through the public surface** of the unit under test: inputs, outputs, DOM, the contract. Do not assert on private members.
- **A test must be able to fail.** For a bug fix, the test is written first and seen failing.
- **No arbitrary waits.** Wait for a condition (`expect.poll`, locator assertions, `whenStable`). A `setTimeout` in a test is a defect.
- **No shared mutable state** between tests; no test depends on execution order.
- **No skipped or focused tests** on `main`. A test that cannot pass yet is not committed; the gap goes into the report.
- **Zoneless test bed.** Tests never import zone.js or `fakeAsync`; use signals, `await fixture.whenStable()` and Vitest fake timers.
- **Fakes come from `testing-internal`.** Each contract has a fake there; a contract test suite runs against both the fake and the default implementation so they cannot drift apart.
- **Render counters** (from `testing-internal`) are how fine-grained reactivity is asserted: "moving node A re-executed exactly these views".

## The parity ratchet

The upstream suite is vendored unchanged and run with `FRAMEWORK=angular`.

- `e2e/parity/passing/WP-xxx.txt` lists the tests a work package has made pass, one title path per line. The union of these files must pass in CI on all three browsers; that part is blocking.
- Every other upstream test still runs and is reported, without failing the build.
- A line is never removed except by the integrator. Passing tests stay passing.
- WP-310 completes the list and makes the whole suite blocking.

Tests that upstream skips for non-React frameworks (three hook-regression specs, one selection-rectangle test) are mirrored by Angular unit or component tests in the work packages named in the briefs.

Vendored specs are never edited. If one cannot pass for a legitimate Angular reason, that is an interface change request and, if accepted, an ADR plus an entry in a documented exclusion list owned by the integrator.

## Server rendering tests

Every component gets two cheap checks in its own work package:

1. **Server-globals guard:** render on the server platform with `window`, `document`, `navigator`, `ResizeObserver` and `requestAnimationFrame` trapped; any access fails the test.
2. **Server render smoke:** the server HTML contains what the component promises (a positioned node, a pattern, a path).

The full matrix (hydration identity, zero layout shift, incremental hydration, event replay, prerendering) is WP-301.

## Coverage

Coverage is a floor, not a goal; a high number with weak assertions fails review.

| Area | Lines and branches |
|---|---|
| `store/**` | 95 percent |
| `behaviors/**`, `inject/**`, `instance/**`, `portal/**` | 90 percent |
| `components/**`, `container/**`, secondary entry points | 85 percent |
| Examples, fixtures, spikes | not measured |

Thresholds are per directory, so a work package cannot hide behind another's coverage.

## Flakiness

- CI retries e2e tests once and records every retry; a test that needed a retry twice in a week is quarantined by the integrator and fixed before the next merge to its area.
- Traces are kept for failed e2e tests.
- WP-310 runs every spec file 50 times as its exit criterion.

## What a work package report must contain

- The commands run and their results.
- Coverage of the owned directories.
- The list of upstream tests now passing, and those pending on another work package.
- For anything not tested: what and why.
