# Risk register

Ordered by how much damage each risk does if it is discovered late. Every technical risk at the top is retired by a spike **before** contracts freeze; that ordering is the main reason wave 0 looks the way it does.

Risks R21 to R28 exist because of decision D3 (an engine of our own instead of a wrapper around `@xyflow/system`). R6 and R12 belonged to the wrapper and are closed.

| # | Risk | If it happens | Mitigation | Retired by |
|---|---|---|---|---|
| R1 | Custom edge components end up in the HTML namespace and do not render. Angular only passes the SVG namespace to dynamically created hosts through `ViewContainerRef.createComponent`, only since 22.1.4, and other anchors are affected by an open bug (angular/angular#70465). | Custom edges, the minimap node template and markers break | Anchor on an `<ng-container>` directly inside an SVG element; require `g[...]` selectors; development-mode namespace diagnostics; template-based edge types and path functions as alternatives; Angular floor 22.2 | WP-010 |
| R2 | Portals (edge labels, toolbars, viewport portal) break hydration. Upstream moves DOM nodes; Angular hydration forbids that. | Hydration errors or re-rendering on every page with labels | Template registry stamped by outlets, never moving nodes; verified pattern in Angular's own hydration tests | WP-011 |
| R3 | Signal reactivity is too coarse or too costly at 10k nodes. A component view shares one reactive consumer with its embedded views; 10k nodes mean tens of thousands of signals and computeds. | Dragging one node re-renders thousands, or memory and start-up time grow too much | One view per node and per edge; a signal per entity with derived geometry and end points; structural equality; measured budgets for time and memory before the store contract is frozen | WP-012, WP-302, WP-312 |
| R4 | The contract freeze is wrong or incomplete. With a runtime of our own there are more contracts than a wrapper would need. | Many agents blocked on interface change requests | Seven spikes first; "frozen" means change-controlled, not immutable; fast-lane requests; the stabilisation lane may refactor across the library | WP-001, PROTOCOL |
| R5 | The integrator becomes the bottleneck (single writer to `main`, owner of every shared path). | Agents wait, branches go stale | Contract-first design minimises requests; merge by critical path; cap concurrency to what the merge queue absorbs; split the role into core and extensions integrators once wave 7 starts | PROTOCOL, D7 |
| R6 | *Closed by D3.* `@xyflow/system` changes or breaks. | n/a | It is no longer a dependency. What remains is R27. | D3 |
| R7 | Agents drift from upstream behaviour while porting. | Subtle incompatibilities users notice when migrating | Three referees: the upstream Playwright suite with a ratchet, differential tests against the upstream functions, the conformance suite against a live React Flow page | WP-003, WP-005, WP-304, WP-310 |
| R8 | Parity target moves: xyflow shipped React Flow 13, Svelte Flow 2 and Vue Flow 2 in November 2026 and will keep releasing. | The matrix goes stale | Pinned commit; validator fails when upstream adds a prop, method or hook; drift report at release | WP-004, WP-322 |
| R9 | The new library builder (`@angular/build:library`, introduced in CLI 22.3) has defects. | Broken packages or blocked secondary entry points | Evaluate in WP-000; the ng-packagr builder is the fallback | WP-000 |
| R10 | Tooling prerequisites: the system Node on the planning machine is older than Angular 22 allows (fnm there has supported versions); TypeScript 7 is npm's `latest` but unsupported. | WP-000 fails on day one | Listed as prerequisites; `.node-version` and an exact TypeScript pin | WP-000 |
| R11 | Naming: "Wireloom" was chosen without an availability check of the npm scope. | A forced rename after publication | Check the scope before the first publish; names live in `plan/manifest/project.mjs` | D1 |
| R12 | *Closed by D3.* `@xyflow/system` reads `process.env.NODE_ENV`. | n/a | It is no longer bundled. | D3 |
| R13 | Angular's CSS custom-property namespacing (`provideCssVarNamespacing`, 22.1) rewrites or isolates the `--xy-*` theme variables. | Theming silently stops working for consumers who enable it | Global stylesheets rather than component styles; explicit test; document the `--global--` prefix if needed | WP-002 |
| R14 | Server and client disagree on node sizes or view order. | Layout shift or hydration discarding the server render | Explicit dimensions and handles for server rendering; nodes without known size stay hidden until measured; identical view order; zero-shift assertion | WP-110, WP-301, WP-311 |
| R15 | Touch and pinch tests only run on Chromium (CDP); WebKit and Firefox touch behaviour is unverified by automation. With our own pointer handling there is no upstream code path to rely on. | Mobile Safari regressions | The sample driver covers the logic on every platform; a manual checklist for touch devices; a real-device run for 1.0 | WP-016, WP-313, WP-322 |
| R16 | Zoneless applications with user components that mutate plain fields never refresh. | "The node does not update" bug reports | Documentation; development-mode hint when a node component receives changing data but has no signal inputs | WP-110, WP-320 |
| R17 | Canvas and WebGL layers hide edges from assistive technology and from text search, and split z-ordering between layers. | Accessibility regressions when the fast renderer is enabled | Renderers are opt-in; the server always renders SVG; an accessible mirror of edges; hybrid mode keeps custom edges in SVG | WP-014, WP-421 |
| R18 | WASM adds weight and boundary overhead without being faster for small graphs. | A larger, slower library | WASM only for compute in workers; every kernel has a JavaScript fallback and ships only with a measured 2x win | WP-014, WP-423 |
| R19 | Windows development: CRLF, long paths, case-insensitive file system. | Spurious diffs and path collisions between agents | `.gitattributes` forces LF; CI runs on Windows and Linux; ownership patterns are compared after normalising separators | WP-000 |
| R20 | Commit signing stops unattended agents. The planning machine signs every commit with a passphrase-protected key; an agent cannot type a passphrase, and must not bypass signing. | Agents stall at their first commit or claim | The tooling follows the signing configuration and never overrides it; the owner chooses how agent commits are signed before the first parallel wave | D10 |
| R21 | Pan and zoom without d3-zoom do not feel or measure like upstream: wheel normalisation per browser and device, pinch, the zoom interpolation, extent constraints, the end of a wheel gesture. The upstream suite compares some zoom values exactly. | Failing parity tests; a canvas that feels "off" to users who know React Flow | A spike records real gesture traces on three browsers and replays them through a prototype before the viewport contract is frozen; the d3 functions are in the oracle for differential tests; tolerances are written into an ADR | WP-015, WP-025, WP-030, WP-103 |
| R22 | Gesture arbitration has gaps. Upstream settles conflicts with special cases spread over filters, class names and flags; some are easy to miss (middle button over a node, right-button pan against the context menu, touch pan while the mouse is reserved for the marquee, a second finger while connecting). | Interactions that fight each other, found late by users | The spike writes every conflict down as a rule with a test; the conformance suite replays generated scenarios against React Flow; the four upstream behaviours already known are listed in ADR-0014 | WP-016, WP-104, WP-304 |
| R23 | The plan is larger than a wrapper: a kernel, a runtime and three referees before the first feature. | A later 1.0; more integrator work | The kernel starts as soon as WP-005 and WP-006 merge and runs in parallel with the spikes; every kernel work package is small and testable in Node; milestones M1 and M2 give usable intermediate results | D3, D6 |
| R24 | Behaviour that upstream never tested is ported wrongly. The upstream suite has fewer than a hundred tests. | Differences nobody notices until a migration | Differential tests over generated input for every pure function; the conformance suite for what needs a DOM; a defaults table that cites upstream file and line | WP-005, WP-006, WP-304 |
| R25 | Derived code without attribution. Ported algorithms, the stylesheet and the data types come from MIT sources (xyflow) and ISC sources (d3). | A licence problem at release | A header comment in every ported file, `NOTICE` in every package with derived code, a release check; Pro examples are never read | D2, WP-002, WP-322 |
| R26 | The differential oracle keeps the upstream packages in the workspace, and one careless import ships them. | xyflow or d3 code in a published bundle | One private package may import them; lint rule, `pnpm why` check and a scan of the built bundles in CI; decision D11 offers recorded results instead | WP-005, D11 |
| R27 | Upstream fixes and features no longer arrive by upgrading a dependency. | Parity erodes release by release | `tools/upstream/diff` maps every upstream change to the work packages and stories that cite the file; changes under `packages/system` are marked "port by hand"; a drift report is part of each release | WP-004, WP-322 |
| R28 | Two authoring modes double the surface: the same behaviour must hold for the array source and for directive sources, and one id may be defined twice. | Bugs that appear in one mode only | The kit is built from the primitives, so the data-driven mode exercises them; a declarative e2e suite mirrors the main scenarios; duplicate ids and two sources for one id are reported as errors | WP-012, WP-190, WP-310 |
| R29 | WebMCP is a draft and it moves. Within a few Chrome versions the entry point and the way to unregister a tool changed, and the draft specification already differs from what Chrome documents. | The adapter stops registering tools after a browser update, or needs a release for every Chrome milestone | The adapter is its own entry point; everything that names the browser API is one binding file with feature detection; the adapter does nothing where the API is missing; its e2e job is reported, not blocking; the catalogue behind it does not depend on WebMCP at all | WP-017, WP-196 |
| R30 | Angular's WebMCP functions are experimental and may be renamed outside major versions. A library that imports them stops compiling for every consumer when that happens. | A broken build after an Angular patch release | Until they are stable the binding registers through the browser API and runs `execute` in the injection context itself; the spike measures what is lost; the switch is a change in one file ([ADR-0017](../docs/adr/0017-agent-tools.md)) | WP-017, WP-196 |
| R31 | Prompt injection and data exposure through tools. Labels and `data` are user content; returned to an agent they can carry instructions. Tools can also reveal private fields or destroy work on an agent's mistake. | An agent acts against the user, or diagram data leaves the page | Tools are off until provided; `expose` and `project` limit what exists and what is visible; read results are marked as untrusted content; consequential commands wait for the application's confirmation; input is validated with limits; every agent edit is one tagged, undoable transaction; agent strings are never used as HTML, selectors or class names | WP-031, WP-195, WP-196, WP-419 |
| R32 | The agent adapters depend on packages the project does not control: the AG-UI client packages and the A2UI Angular renderer, which is below version 1.0 and has its own Angular peer range. | A plugin that cannot be installed with the current Angular, or that breaks on a renderer release | Optional peers of the plugin packages only; each third-party API is touched in one file; tests run on scripted streams without those packages' transports; the spike records versions and requirements | WP-017, WP-418, WP-419 |
| R33 | Tool descriptions are written for a model, and a model follows them literally. A vague or wrong description makes agents misuse a command even though the code is right. | Agents that call the wrong tool or pass wrong arguments | Descriptions and schemas are public API and part of the API golden; the size budgets of the WebMCP guidance are linted; the scripted assistant examples exercise every built-in tool; a guide for authors | WP-195, WP-320 |

## Assumptions that were reported by research but not verified by running code

These come from reading the Angular 22.3.2 sources and changelogs, not from an Angular installation. Each is re-checked by the work package named.

| Assumption | Checked by |
|---|---|
| `ViewContainerRef.createComponent` gives a `g[...]` component the SVG namespace when its anchor is an `<ng-container>` directly inside an SVG element | WP-010 |
| A `TemplateRef` stamped by another component hydrates when the declaring component is hydrated | WP-011 |
| Views created through a container in server order are claimed by hydration; `createComponent` + `insert` is not | WP-010, WP-011 |
| A computed that re-evaluates to an equal value does not re-execute templates | WP-012 |
| A signal and two computeds per entity stay within the memory and start-up budget at 10k nodes | WP-012 |
| A model input on a host directive (`[(position)]` on `wlNode`) can be written by the library during a drag without an extra change detection pass per frame | WP-012 |
| `inputBinding` with an undeclared input throws NG0315 in development mode and is ignored in production | WP-010 |
| `OnPush` is the default change detection strategy in Angular 22 | WP-000 |
| Vitest browser mode works through `@angular/build:unit-test` with the Playwright provider | WP-013 |
| Pointer capture and one non-passive wheel listener on the flow element are enough for every upstream interaction, including inside shadow DOM | WP-016 |

The facts about WebMCP, AG-UI and A2UI in [agent-interfaces.md](../docs/research/agent-interfaces.md) were read from specifications and documentation on 2026-12-23, not from a running browser or an installed package:

| Assumption | Checked by |
|---|---|
| Chromium with the WebMCP flag exposes `document.modelContext.registerTool(tool, { signal })`, and a registered tool can be listed and called from page script, which is what the tests rely on | WP-017 |
| The browser neither validates tool input against the schema nor applies defaults, and a thrown error reaches the agent without its message | WP-017 |
| `declareExperimentalWebMcpTool` and direct registration can coexist on one page, and both are silent on the server and in a browser without WebMCP | WP-017 |
| An AG-UI state delta is an RFC 6902 patch that can be converted to changes when the shared state is keyed by id | WP-017 |
| The A2UI Angular renderer accepts a custom catalog whose component wraps `<wire-loom>`, within an Angular range this project supports | WP-017 |

## Facts about upstream that were verified in the pinned source

Read at commit `510a0c407862`, not run. They are cited by stories and briefs.

| Fact | Where |
|---|---|
| The aria-label config holds the node descriptions under swapped keys, and React compensates when it reads them | `system/src/utils/constants.ts`, React `A11yDescriptions` |
| React pans to a focused node using its relative position; Vue uses the absolute one | React `NodeWrapper`, Vue node wrapper |
| React adds a new edge only when uncontrolled, Svelte always after `onbeforeconnect`, Vue never | React `onConnectExtended`, Svelte store, Vue handle composable |
| React shows reconnect anchors only when `onReconnect` is passed | React `EdgeWrapper` |
| The closest handle is found by walking every node on every pointer move | `system/src/xyhandle/utils.ts` |
| With `preventScrolling` off the wheel does not zoom, a pinch still does | `system/src/xypanzoom/eventhandler.ts` |
| Nodes carry the no-pan class only when they are draggable | React `NodeWrapper` |
| One upstream spec imports engine source by a relative path | `tests/playwright/e2e/reconnect-edge.spec.ts` |
