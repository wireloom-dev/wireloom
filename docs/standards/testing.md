# Testing standard

Which test goes where, and what "tested" means for a work package. Why it looks like this, and what the upstream suite assumes, is in [ADR-0022](../adr/0022-test-infrastructure.md).

## Layers

| Layer | Tool | Runs in | Lives in | Use it for |
|---|---|---|---|---|
| Kernel unit | Vitest | plain Node, no DOM, no global defined | next to the source in `packages/kernel`, `*.spec.ts` | Every kernel function and interaction session |
| Differential | Vitest + the `differential()` helper of `tools/oracle` | plain Node | next to the source, `*.oracle.spec.ts` | The same generated input into a kernel function and the pinned upstream function; results compared with a stated tolerance |
| Unit | Vitest | jsdom | next to the source, `*.spec.ts` | Runtime services, transactions, state modes, commands, gestures driven by the sample driver and a manual clock |
| Component | Vitest browser mode (Playwright provider) | real Chromium | next to the source, `*.browser.spec.ts` | Anything that depends on layout, real pointer, wheel or touch input, measurement, SVG, shadow DOM |
| Type | `expectTypeOf` | type checker | `*.test-d.ts` | Generic inference of node and edge types through inputs, templates, directives and inject functions |
| Parity e2e | Playwright | Chromium, Firefox, WebKit | `upstream/tests/playwright/e2e` (vendored, unmodified), configured in `e2e/parity` | Behavioural parity of the kit with xyflow |
| Conformance e2e | Playwright | Chromium | `e2e/conformance` against `apps/reference` and `apps/examples` | One scripted interaction replayed against a React Flow page and an Angular page; results compared |
| Declarative e2e | Playwright | Chromium | `e2e/declarative` | The declarative authoring mode behaves like the data-driven mode |
| Examples e2e | Playwright + axe-core | Chromium; all three with `E2E_BROWSERS` | `e2e/examples` against `apps/examples` | Every page of the example groups renders, writes nothing to the console, has no new axe finding, and does what it shows. The pages with WebGL run after the others and alone (`webgl.config.ts`): without a graphics card they need the whole processor |
| Agents e2e | Playwright | a Chromium started with the WebMCP flag, in its own CI job | `e2e/agents` | The tools of a flow called through the browser API. Reported, not blocking, until WebMCP ships without a flag |
| SSR e2e | Playwright | server + browser | `e2e/ssr` against `apps/ssr-fixture` | Server HTML, hydration, event replay. Against a development build, because a production build does not report a hydration mismatch; `e2e/ssr/expect-hydrates.ts` compares the elements before and after |
| Accessibility e2e | Playwright + axe-core | browser | `e2e/a11y` | Automated rules, keyboard walkthroughs, announcements |
| Performance | Playwright tracing | Chromium | `e2e/bench` against `apps/bench` | Budgets relative to React Flow |

Choose the lowest layer that can observe the behaviour. Most behaviour of this library is a kernel function or a session, so most tests need no browser at all. jsdom has no layout: a test that needs an element's size, a real drag or an SVG path length is a component test.

## Rules

- **Test behaviour through the public surface** of the unit under test: inputs, outputs, DOM, the contract. Do not assert on private members.
- **A test must be able to fail.** For a bug fix, the test is written first and seen failing.
- **No arbitrary waits.** Wait for a condition (`expect.poll`, locator assertions, `whenStable`). A `setTimeout` in a test is a defect.
- **Time is the manual clock.** Anything driven by time (transitions, auto-pan, long press, batched measurement) is tested with a `ManualClock`. Fake timers are not needed and not used for library code.
- **Each test file has a page of its own** (`isolate` in `angular.json`), in jsdom too. Loading `@angular/platform-server` puts the whole process into server mode and nothing takes that back, so without it a file fails or passes by what has run before it. Within a file, keep server renders apart from tests of a flow in the page.
- **Gestures are tested with the sample driver** in jsdom, and once in a real browser with real input. The two must agree.
- **No shared mutable state** between tests; no test depends on execution order.
- **No skipped or focused tests** on `main`. A test that cannot pass yet is not committed; the gap goes into the report.
- **Zoneless test bed.** Tests never import zone.js or `fakeAsync`; use signals and `await fixture.whenStable()`.
- **Fakes come from `testing-internal`.** Each contract has a fake there; a contract test suite runs against both the fake and the default implementation so they cannot drift apart.
- **Stubs have specs too.** `stubs.spec.ts` in a feature directory says what the stubs of WP-001 promise. The work package that replaces them deletes it.
- **Flaky tests.** Playwright retries once in CI and never locally; Vitest never retries. A test that needs its retry twice in a week goes into the quarantine list of the integrator, with a date and a reason, and is fixed before the next merge to its area. The source is not marked `skip`.
- **Render counters** (from `testing-internal`) are how fine-grained reactivity is asserted: "moving node A re-executed exactly these views".
- **Tools are tested through `FlowTools.call()`**, the door an agent uses, with a table that covers every way a call can end: invalid input, unknown tool, unavailable, refused by a guard, refused by the confirmation, an exception, success. Each row asserts the answer and that the graph is fully changed or unchanged. The validator has property tests and hostile-input tests.
- **No model and no network in a test.** An agent is a script: a fixed list of tool calls, AG-UI events or A2UI messages. WebMCP is tested with the fake model context of `@wireloom/primitives/webmcp/testing`, and once in a real browser.
- **Counters prove cost.** "No node outside the radius is visited" and "the number of listeners does not depend on the number of nodes" are asserted with a counter, not argued.

## Stories

Every work package has stories in `plan/stories/`, each with acceptance criteria. A story is met when each criterion has a test (or, for a document or a decision, a file) that shows it. The report lists them:

| Story | Criterion | Evidence |
|---|---|---|
| US-111-07 | Auto-pan stops when the dragged node is removed | `auto-pan.spec.ts › stops when the node is removed`; upstream `nodes.spec.ts › Nodes › dragging › stops auto-panning when the dragged node is deleted` |

A criterion that is not met is reported as not met, with what was tried. It is never dropped from the table.

## The three referees

### The parity ratchet

The upstream suite is vendored unchanged under `upstream/tests/playwright/e2e` and run with `FRAMEWORK=angular` against the kit.

- `e2e/parity/passing/WP-xxx.txt` lists the tests a work package has made pass, one title path per line. The union of these files must pass in CI on all three browsers; that part is blocking.
- Every other upstream test still runs and is reported, without failing the build.
- A line is never removed except by the integrator. Passing tests stay passing.
- WP-310 completes the list and makes the whole suite blocking.
- One upstream spec (`reconnect-edge.spec.ts`) imports engine source by a relative path. A generated import shim under `upstream/packages` re-exports the same names from `@wireloom/kernel`, so the unmodified spec tests our kernel.

Tests that upstream skips for non-React frameworks (three hook-regression specs, one selection-rectangle test) are mirrored by Angular unit or component tests in the work packages named in the briefs.

Vendored specs are never edited. If one cannot pass for a legitimate Angular reason, that is an interface change request and, if accepted, an ADR plus an entry in a documented exclusion list owned by the integrator.

### Differential tests

`tools/oracle` installs the pinned upstream packages as a development dependency of a private workspace package. It is the only place in the library workspace, besides the reference applications, that may import them.

- Every kernel function ported from upstream has a `*.oracle.spec.ts` that compares it with the upstream function over generated input, or a written reason why it cannot (the function needs a DOM, or it deviates on purpose).
- A tolerance is stated per test. Exact equality is the default; a tolerance needs a sentence of justification.
- A deliberate deviation is recorded next to the test with the ADR that allows it.
- Whether the oracle calls the installed package (`live`) or compares with recorded results (`golden`) is decision D11.

### The conformance suite

What needs a DOM cannot be compared in Node. WP-304 builds the same pages with React Flow (`apps/reference`) and with this library, replays one scripted interaction against both with real input and compares what came out: positions, selection, edges, viewport and the order of events. Scenarios are generated from seeds and a failing one is shrunk to its shortest form. Every difference is fixed, filed for the stabilisation lane, or recorded as a deliberate deviation with an ADR; the report has no unclassified entry.

## Server rendering tests

Every component and directive gets two cheap checks in its own work package:

1. **Server-globals guard:** render on the server platform with `window`, `document`, `navigator`, `ResizeObserver` and `requestAnimationFrame` trapped; any access fails the test. The same test asserts that nothing was attached and nothing was scheduled.
2. **Server render smoke:** the server HTML contains what the part promises (a positioned node, a pattern, a path).

The full matrix (hydration identity, zero layout shift, incremental hydration, event replay, prerendering) is WP-301.

## Coverage

Coverage is a floor, not a goal; a high number with weak assertions fails review.

| Area | Lines and branches |
|---|---|
| `packages/kernel/**` | 95 percent |
| Primitives: `scope/**`, `state/**`, `input/**`, `keyboard/**`, `clock/**`, `measure/**`, `spatial/**` | 95 percent |
| Primitives: every other directory | 90 percent |
| Kit and secondary entry points | 85 percent |
| Extensions: every entry point | 90 percent |
| Examples, fixtures, spikes, reference applications | not measured |

Thresholds are per directory, so a work package cannot hide behind another's coverage.

## Flakiness

- CI retries e2e tests once and records every retry; a test that needed a retry twice in a week is quarantined by the integrator and fixed before the next merge to its area.
- Traces are kept for failed e2e tests.
- WP-310 runs every spec file 50 times as its exit criterion.

## What a work package report must contain

- The commands run and their results.
- The story table: every story and criterion with its evidence, or "not met" with what was tried.
- Coverage of the owned directories.
- The list of upstream tests now passing, and those pending on another work package.
- For anything not tested: what and why.
