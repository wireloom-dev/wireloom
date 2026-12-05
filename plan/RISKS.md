# Risk register

Ordered by how much damage each risk does if it is discovered late. Every technical risk at the top is retired by a spike **before** contracts freeze; that ordering is the main reason wave 0 looks the way it does.

| # | Risk | If it happens | Mitigation | Retired by |
|---|---|---|---|---|
| R1 | Custom edge components end up in the HTML namespace and do not render. Angular only passes the SVG namespace to dynamically created hosts through `ViewContainerRef.createComponent`, only since 22.1.4, and other anchors are affected by an open bug (angular/angular#70465). | Custom edges, the minimap node template and markers break | Anchor on an `<ng-container>` directly inside an SVG element; require `g[...]` selectors; dev-mode namespace diagnostics; template-based edge types as the alternative; Angular floor 22.2 | WP-010 |
| R2 | Portals (edge labels, toolbars, viewport portal) break hydration. Upstream moves DOM nodes; Angular hydration forbids that. | Hydration errors or re-rendering on every page with labels | Template registry stamped by outlets, never moving nodes; verified pattern in Angular's own hydration tests | WP-011 |
| R3 | Signal reactivity is too coarse at 10k nodes. A component view shares one reactive consumer with its embedded views, and `inputBinding` updates dirty every ancestor view. | Dragging one node re-renders thousands | One component per node and per edge; keyed signals fed by the changed-id sets the engine returns; data through DI signals rather than input bindings; measured budgets | WP-012, WP-302, WP-312 |
| R4 | The contract freeze is wrong or incomplete. | Many agents blocked on interface change requests | Spikes first; "frozen" means change-controlled, not immutable; fast-lane requests; the stabilisation lane may refactor across core | WP-001, PROTOCOL |
| R5 | The integrator becomes the bottleneck (single writer to `main`, owner of every shared path). | Agents wait, branches go stale | Contract-first design minimises requests; merge by critical path; cap concurrency to what the merge queue absorbs; split the role into core and extensions integrators once wave 6 starts | PROTOCOL, D7 |
| R6 | `@xyflow/system` changes or breaks. It declares itself not intended for unrelated libraries and has no stability promise. | Forced upgrade work or a broken build | Exact pin; `tools/upstream/diff` maps upstream changes to work packages; vendoring is permitted by the licence as the fallback | WP-004, D3 |
| R7 | Agents drift from upstream behaviour while "porting". | Subtle incompatibilities users notice when migrating | The upstream Playwright suite runs unmodified against Angular with a ratchet: once a test passes it must keep passing | WP-003, WP-310 |
| R8 | Parity target moves: xyflow shipped React Flow 13, Svelte Flow 2 and Vue Flow 2 in November 2026 and will keep releasing. | The matrix goes stale | Pinned commit; validator fails when upstream adds a prop, method or hook; drift report at release | WP-004, WP-322 |
| R9 | The new library builder (`@angular/build:library`, introduced in CLI 22.3) has defects. | Broken packages or blocked secondary entry points | Evaluate in WP-000; the ng-packagr builder is the fallback | WP-000 |
| R10 | Tooling prerequisites: Node on the planning machine is older than Angular 22 allows; TypeScript 7 is npm's `latest` but unsupported. | WP-000 fails on day one | Listed as prerequisites; `.node-version` and an exact TypeScript pin | WP-000 |
| R11 | Naming and trademark: "Angular Flow" suggests an official Angular or xyflow product. | A forced rename after publication | Decide before WP-001; names live in one manifest line | D1 |
| R12 | `@xyflow/system` reads `process.env.NODE_ENV`, which does not exist in the browser. | Runtime error or dev-only code shipped to production | Build-time define verified for browser and server bundles | WP-000, WP-013 |
| R13 | Angular's CSS custom-property namespacing (`provideCssVarNamespacing`, 22.1) rewrites or isolates the `--xy-*` theme variables. | Theming silently stops working for consumers who enable it | Global stylesheets rather than component styles; explicit test; document the `--global--` prefix if needed | WP-002 |
| R14 | Server and client disagree on node sizes or view order. | Layout shift or hydration discarding the server render | Explicit dimensions and handles for server rendering; nodes without known size stay hidden until measured; identical view order; zero-shift assertion | WP-110, WP-301, WP-311 |
| R15 | Touch and pinch tests only run on Chromium (CDP); WebKit and Firefox touch behaviour is unverified by automation. | Mobile Safari regressions | Manual test checklist for touch devices before release; real-device run for 1.0 | WP-313, WP-322 |
| R16 | Zoneless applications with user components that mutate plain fields never refresh. | "The node does not update" bug reports | Documentation; dev-mode hint when a node component receives changing data but has no signal inputs | WP-110, WP-320 |
| R17 | Canvas and WebGL layers hide edges from assistive technology and from text search, and split z-ordering between layers. | Accessibility regressions when the fast renderer is enabled | Renderers are opt-in; the server always renders SVG; an accessible mirror of edges; hybrid mode keeps custom edges in SVG | WP-014, WP-421 |
| R18 | WASM adds weight and boundary overhead without being faster for small graphs. | A larger, slower library | WASM only for compute in workers; every kernel has a JS fallback and ships only with a measured 2x win | WP-014, WP-423 |
| R19 | Windows development: CRLF, long paths, case-insensitive file system. | Spurious diffs and path collisions between agents | `.gitattributes` forces LF; CI runs on Windows and Linux; ownership patterns are compared after normalising separators | WP-000 |
| R20 | Commit signing stops unattended agents. The planning machine signs every commit with a passphrase-protected key; an agent cannot type a passphrase, and must not bypass signing. | Agents stall at their first commit or claim | The tooling follows the signing configuration and never overrides it; the owner chooses how agent commits are signed before the first parallel wave | D10 |

## Assumptions that were reported by research but not verified by running code

These come from reading the Angular 22.3.2 sources and changelogs, not from an Angular installation. Each is re-checked by the work package named.

| Assumption | Checked by |
|---|---|
| `ViewContainerRef.createComponent` gives a `g[...]` component the SVG namespace when its anchor is an `<ng-container>` directly inside an SVG element | WP-010 |
| A `TemplateRef` stamped by another component hydrates when the declaring component is hydrated | WP-011 |
| Views created through a container in server order are claimed by hydration; `createComponent` + `insert` is not | WP-010, WP-011 |
| A computed that re-evaluates to an equal value does not re-execute templates | WP-012 |
| `inputBinding` with an undeclared input throws NG0315 in dev mode and is ignored in production | WP-010 |
| `OnPush` is the default change detection strategy in Angular 22 | WP-000 |
| Vitest browser mode works through `@angular/build:unit-test` with the Playwright provider | WP-013 |
