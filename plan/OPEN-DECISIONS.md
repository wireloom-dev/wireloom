# Decisions for the owner

Decisions only the repository owner can make. Each open one has a recommended default; the plan proceeds on the default unless told otherwise, and each has a deadline after which changing it becomes expensive.

| # | Decision | State | Decide before |
|---|---|---|---|
| D1 | Product name, npm scope, selector prefix | Open. Default: keep the working names for development; choose the public name before contracts freeze | WP-001 |
| D2 | Licence and xyflow attribution | Open. Default: MIT; ship the upstream notice; keep an attribution link to xyflow with the same opt-out upstream offers | WP-000 |
| D3 | Engine strategy | **Decided 2026-12-23: an Angular-native engine. xyflow is the reference, not a dependency** ([ADR-0011](../docs/adr/0011-angular-native-engine.md)) | done |
| D4 | Workspace tooling | Open. Default: Angular CLI + pnpm workspaces, no Nx | WP-000 |
| D5 | Repository hosting, remote and CI | Open. Default: a private GitHub repository with Actions | first parallel wave (after WP-001) |
| D6 | Scope of 1.0 and priority of the beyond-parity wave | Open. Default: 1.0 = parity + SSR + both authoring modes + composition API; extensions follow | WP-400 |
| D7 | How agents are run | Open. Default: an orchestrator session, 4 to 6 agents at once | first parallel wave |
| D8 | Lowest supported Angular version | Open. Default: `^22.2.0` | WP-000 |
| D9 | Browser support | Open. Default: latest two versions of Chromium, Firefox and Safari | WP-002 |
| D10 | How agent commits are signed | Open. Default: a dedicated signing key for agents, configured for this repository only | first parallel wave |
| D11 | Test oracle: live upstream package or recorded results | Open. Default: live, as a development dependency of one private package | WP-005 |
| D12 | Three npm packages or one with three entry points | Open. Default: three packages (`kernel`, `primitives`, `core`) | WP-000 |
| D13 | Agent support: what is in 1.0 | Requirement given 2026-12-23 (first-class WebMCP; AG-UI and A2UI where relevant). Open: the cut. Default: the tool catalogue and the WebMCP adapter in 1.0, AG-UI and A2UI as extension packages ([ADR-0017](../docs/adr/0017-agent-tools.md)) | WP-001 |

## D1 · Names

Working names: product **Angular Flow**, scope `@angular-flow/*` with the packages `kernel`, `primitives` and `core`, root element `<angular-flow>`, prefix `af` (`<af-handle>`, `afNode`, `afNodeType`, `injectFlow()`).

Things to weigh before publishing under these names:

- "Angular" is a Google trademark and "React Flow" / "Svelte Flow" are xyflow's product names. "Angular Flow" reads like an official xyflow product, which this is not, and after decision D3 it does not even contain their engine. A distinct name avoids both problems (the community convention is an `ngx-` prefix or an unrelated brand).
- npm availability of the scope and name has **not** been checked on purpose, so that the project name was never sent to an outside service. Check it yourself or tell an agent to.
- Existing packages in the same space: `ngx-vflow`, `ngx-xyflow`, `@foblex/flow`, `ng-diagram`, `@angflow/angular`, `@devdao01/ngflow`. See [docs/research/prior-art.md](../docs/research/prior-art.md).

The **CSS class prefix of the kit stays `angular-flow__*`** whatever the product is called: it is what lets the upstream test suite run unchanged with `FRAMEWORK=angular`, and what lets stylesheets written for xyflow be ported by a search and replace. The primitives write no such classes.

A rename is cheap until WP-001 (one line in `plan/manifest/project.mjs`, then re-render) and expensive after it.

## D2 · Licence and attribution

xyflow is MIT, Copyright (c) 2019-2025 webkid GmbH. Nothing of it is a dependency any more, but parts of this library are **derived from it**: the data types and their field names, algorithms ported into the kernel (edge paths, clamping, extents, the connection rules), the stylesheet, and the vendored test suite. The smooth zoom interpolation and the extent constraint follow d3-interpolate and d3-zoom (ISC). So, whatever licence is chosen for this project:

- ship the upstream notices in `NOTICE` in every package that contains derived code;
- keep a header comment naming the upstream file and commit in every ported file;
- keep the upstream LICENSE next to the vendored tests.

MIT for this project keeps that simple.

React Flow renders a small attribution link and asks users to keep it unless they support the project. Recommended: keep an attribution to xyflow by default with the same `proOptions.hideAttribution` opt-out. The design, the behaviour and the tests that prove this library come from their work.

## D3 · Engine strategy (decided)

The owner decided on 2026-12-23: read the xyflow source and build the equivalent natively for Angular, with a better system design, instead of wrapping `@xyflow/system`.

What that means in the plan:

- No runtime dependency on `@xyflow/*` or d3. The engine is `@angular-flow/kernel` (pure TypeScript) plus the runtime of `@angular-flow/primitives` ([ADR-0011](../docs/adr/0011-angular-native-engine.md) to [ADR-0016](../docs/adr/0016-two-authoring-modes.md)).
- xyflow stays the reference for behaviour, data shapes and tests. Three referees keep the port honest: the vendored upstream Playwright suite, differential tests against the published upstream functions, and a conformance suite against a live React Flow page ([testing.md](../docs/standards/testing.md#the-three-referees)).
- The cost is real: wave 1 (eleven kernel work packages) and most of wave 2 exist only because of this decision, and upstream fixes no longer arrive by upgrading a dependency; `tools/upstream/diff` (WP-004) lists what has to be ported by hand for a newer upstream commit.
- The gain is what the wrapper could not give: per-entity signals instead of a mutated lookup, one listener set, gestures, commands and transactions as extension seams, a declarative authoring mode, the same code on the server, and no d3 in the bundle.

Worth doing either way: tell the xyflow team about the project. They declined to maintain a Solid port but offered to answer questions for forks, and an Angular port is the most requested missing framework in their discussions.

## D4 · Workspace tooling

Angular CLI + pnpm workspaces is recommended: the CLI's new library builder (`@angular/build:library`, 22.3) and unit-test builder (Vitest) are first-party, and Nx 24.1 only supports Angular up to 22.2. Nx can be added later if build caching becomes a need. Avoid pnpm `catalog:` entries: `ng update` aborts on them. The kernel is a plain TypeScript package and needs no Angular builder.

## D5 · Hosting and CI

The claim protocol works in a single clone with worktrees. As soon as agents work from different clones or machines, claims must be pushed to a shared remote, and the gates should run in CI rather than on trust. Nothing in this repository has been pushed anywhere.

## D6 · Scope of 1.0

Default: 1.0 is waves 0 to 6 (the kernel, the runtime, parity with xyflow in the kit, the declarative mode, SSR, composition API, docs, schematics, examples, then the stabilisation lane). Wave 7 can start as soon as WP-170 is merged, so if an extension matters more than the release date (for example the Canvas/WebGL renderer, or undo/redo), say so and it moves forward. The integrator is the shared bottleneck between the two.

A smaller first release is possible because of the layering: the kernel and the primitives are useful without the kit. That is an option, not the default.

## D7 · Running agents

See [PROTOCOL.md](PROTOCOL.md#running-agents). The dependency graph allows up to twenty-one work packages at once at its widest level; the real limit is how fast one integrator can review and merge. `node tools/plan/validate.mjs` prints the current shape of the graph.

## D8 · Angular peer range

Development uses the latest 22.3.x. The recommended floor is 22.2.0: custom edges are components hosted inside SVG, and the fix that gives dynamically created components the SVG namespace shipped in 22.1.4. Angular 23 is expected around June 2027; widen the range when it exists. The WP-010 spike confirms or raises the floor.

## D9 · Browsers

The upstream stylesheet relies on `light-dark()` and `color-scheme` for theming, which sets a floor of roughly Chrome 123, Firefox 120 and Safari 17.5 (all mid-2024). The input pipeline uses Pointer Events and pointer capture, which all of those support. Recommended: the latest two versions of Chromium, Firefox and Safari, tested in CI through Playwright's Chromium, Firefox and WebKit. Supporting older browsers would mean maintaining a diverging stylesheet.

## D10 · Signing agent commits

The machine this plan was written on signs every commit (`commit.gpgsign`) with a passphrase-protected GPG key. An unattended agent cannot enter a passphrase, and the protocol forbids bypassing signing, so agents stall at their first commit until this is decided. The plan tooling follows whatever is configured: `tools/plan/claim.mjs` signs the claim commit when `commit.gpgsign` is on and claims nothing if signing fails.

- **A dedicated signing key for agents (recommended).** A separate key without a passphrase (GPG, or an SSH key with `gpg.format = ssh`), set in this repository's own configuration. Every commit stays signed, agent commits are distinguishable from yours, and your personal key is never used unattended.
- **Sign only what reaches `main`.** Turn signing off for this repository's agent branches and have the integrator sign each `--no-ff` merge. The signature then means "reviewed and merged". Not compatible with a host rule that requires every commit to be signed.
- **Your own key, attended.** Works only while someone is present to unlock the key, or while the gpg agent has it cached.

## D11 · The test oracle

Differential tests compare each kernel function with the upstream function. Two ways to have the upstream result:

- **Live (recommended).** `tools/oracle` is a private, never published workspace package with the pinned `@xyflow/system` and `@xyflow/react` as development dependencies. Tests call both functions with generated input. Strongest check, because the input space is not limited to what was recorded. The upstream packages are then installed on developer machines and in CI, but nothing shipped can import them: a lint rule, `pnpm why` and a check of the built bundles enforce it.
- **Golden.** The upstream functions are run once and their results recorded as JSON; tests compare with the recording. No upstream package in the workspace at all, at the price of a fixed input set and a manual re-recording for every new pin.

WP-005 builds the switch for both, so this can be changed later without touching the tests. The same choice applies to the React Flow page of the conformance suite (WP-304).

## D12 · Package split

[ADR-0012](../docs/adr/0012-three-layers.md) puts the three layers in three npm packages. The layering itself is decided; how it is published is still open:

- **Three packages (recommended):** `@angular-flow/kernel`, `@angular-flow/primitives`, `@angular-flow/core`. The kernel is usable without Angular (a server, a worker, another framework); the layer rule "the kit imports the primitives only by package name" is enforced by the module system; applications still install one package, `core`, which depends on the other two.
- **One package with three entry points:** `@angular-flow/core`, `/primitives`, `/kernel`. One version, one changelog, one install; the layer rule is enforced by lint only, and the kernel carries an Angular peer dependency it does not need.

Changing this after WP-000 means moving directories that many work packages own. Decide before WP-000.

## D13 · Agent support

The owner asked for first-class WebMCP support, and for AG-UI and A2UI where they are relevant. [ADR-0017](../docs/adr/0017-agent-tools.md) answers with one tool catalogue in the core and a thin adapter per protocol; [agent-interfaces.md](../docs/research/agent-interfaces.md) has the facts. What is still the owner's call:

- **What ships in 1.0 (default):** the catalogue (`withAgentTools()`, the graph commands, validation, confirmation, projection: WP-031, WP-195) and the WebMCP adapter (WP-196). AG-UI (WP-418) and A2UI (WP-419) are extension packages in wave 7, because they need third-party packages and only help applications that already use those protocols. Either can move forward: both depend only on WP-195 and WP-400.
- **WebMCP while it is a draft.** The adapter is built now, against an API that is behind a flag and still changes (risk R29). The alternative is to ship the catalogue in 1.0 and the adapter when a browser ships WebMCP without a flag; the catalogue is useful without it, through `injectFlowTools()` and AG-UI.
- **The binding.** Default: register through the browser API until Angular's WebMCP functions are stable, then switch (risk R30). The WP-017 spike confirms or reverses this.
- **Off by default.** Tools exist only where the application provides `withAgentTools()`. This is a security default and is not proposed as a choice.

Decide before WP-001, because the tool metadata of a command and the `FlowTools` contract are frozen there.

## Prerequisites on the development machine

Not decisions, but they block WP-000:

- **Node.** Angular 22 requires `^22.22.3 || ^24.15.0 || >=26.0.0`. On the machine this plan was written on, the system Node (the one PowerShell finds) is 22.18.0, which is too old; the version manager fnm on the same machine has 22.23.2, 24.22.2 and newer, and shells that load fnm use 24.22.2. WP-000 adds a `.node-version` file; until then run `fnm use 24` in the shell that runs the Angular CLI, or update the system Node.
- **TypeScript.** Angular 22 requires `>=6.0 <6.1`. npm's `latest` is 7.x; do not install it.
- **Git signing.** On the planning machine git could not find the configured signing key: it runs the `gpg` bundled with Git for Windows, while the key lives in the keyring of a separate GnuPG installation. Setting `gpg.program` to that installation's `gpg.exe` fixes it.
