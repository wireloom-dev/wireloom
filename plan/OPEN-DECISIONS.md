# Open decisions

Decisions only the repository owner can make. Each has a recommended default; the plan proceeds on the default unless told otherwise, and each decision has a deadline after which changing it becomes expensive.

| # | Decision | Recommended default | Decide before |
|---|---|---|---|
| D1 | Product name, npm scope, selector prefix | Keep the working names for development; choose the public name before contracts freeze | WP-001 |
| D2 | Licence and xyflow attribution | MIT; keep an attribution link to xyflow, with the same opt-out upstream offers | WP-000 |
| D3 | Depend on `@xyflow/system` or vendor it | Depend on it, pinned to an exact version | WP-000 |
| D4 | Workspace tooling | Angular CLI + pnpm workspaces, no Nx | WP-000 |
| D5 | Repository hosting, remote and CI | A private GitHub repository with Actions | first parallel wave (after WP-001) |
| D6 | Scope of 1.0 and priority of the beyond-parity wave | 1.0 = parity + SSR + composition API; extensions follow | WP-400 |
| D7 | How agents are run | An orchestrator session, 4 to 6 agents at once | first parallel wave |
| D8 | Lowest supported Angular version | `^22.2.0` | WP-000 |
| D9 | Browser support | Latest two versions of Chromium, Firefox and Safari | WP-002 |
| D10 | How agent commits are signed | A dedicated signing key for agents, configured for this repository only | first parallel wave |

## D1 · Names

Working names: product **Angular Flow**, scope `@angular-flow/*`, root element `<angular-flow>`, prefix `af` (`<af-handle>`, `afNodeType`, `injectFlow()`).

Things to weigh before publishing under these names:

- "Angular" is a Google trademark and "React Flow" / "Svelte Flow" are xyflow's product names. "Angular Flow" reads like an official xyflow product, which this is not. A distinct name avoids both problems (the community convention is an `ngx-` prefix or an unrelated brand).
- npm availability of the scope and name has **not** been checked on purpose, so that the project name was never sent to an outside service. Check it yourself or tell an agent to.
- Existing packages in the same space: `ngx-vflow`, `ngx-xyflow`, `@foblex/flow`, `ng-diagram`, `@angflow/angular`, `@devdao01/ngflow`. See [docs/research/prior-art.md](../docs/research/prior-art.md).

The **CSS class prefix stays `angular-flow__*`** whatever the product is called: it comes from passing `lib: 'angular'` to the engine and is what lets the upstream test suite run unchanged with `FRAMEWORK=angular`.

A rename is cheap until WP-001 (one line in `plan/manifest/project.mjs`, then re-render) and expensive after it.

## D2 · Licence and attribution

xyflow is MIT, Copyright (c) 2019-2025 webkid GmbH. MIT for this project keeps things simple. Whatever the choice: ship the upstream copyright notice (NOTICE file), and keep it next to the vendored upstream tests.

React Flow renders a small attribution link and asks users to keep it unless they support the project. Recommended: keep an attribution to xyflow by default with the same `proOptions.hideAttribution` opt-out, since this library exists because of their engine.

## D3 · Engine strategy

`@xyflow/system` says of itself that it is a shared layer for React Flow, Svelte Flow and Vue Flow and "is not intended for use with unrelated libraries", and it has no API documentation. Until November 2026 it was versioned 0.0.x and it shipped breaking changes in 1.0.0. First-party packages pin it exactly.

- **Depend on it, pinned exactly (recommended).** Smallest code base, identical behaviour, upstream fixes for free. `tools/upstream` (WP-004) reports what changed between pins.
- **Vendor it.** Full control and no surprise breakage, at the cost of merging upstream changes by hand. The licence allows it. This remains the fallback if upstream ever closes the package.

Worth doing either way: tell the xyflow team about the project. They declined to maintain a Solid port but offered to answer questions for forks, and an Angular port is the most requested missing framework in their discussions.

## D4 · Workspace tooling

Angular CLI + pnpm workspaces is recommended: the CLI's new library builder (`@angular/build:library`, 22.3) and unit-test builder (Vitest) are first-party, and Nx 24.1 only supports Angular up to 22.2. Nx can be added later if build caching becomes a need. Avoid pnpm `catalog:` entries: `ng update` aborts on them.

## D5 · Hosting and CI

The claim protocol works in a single clone with worktrees. As soon as agents work from different clones or machines, claims must be pushed to a shared remote, and the gates should run in CI rather than on trust. Nothing in this repository has been pushed anywhere.

## D6 · Scope of 1.0

Default: 1.0 is waves 0 to 5 (parity with xyflow, SSR, composition API, docs, schematics, examples). Wave 6 can start as soon as WP-170 is merged, so if an extension matters more than the release date (for example the Canvas/WebGL renderer, or undo/redo), say so and it moves forward. The integrator is the shared bottleneck between the two.

## D7 · Running agents

See [PROTOCOL.md](PROTOCOL.md#running-agents). By dependency level the graph allows 7 agents during the spikes, 2 to 6 during the core phase and up to 18 when the extension wave opens; the real limit is how fast one integrator can review and merge.

## D8 · Angular peer range

Development uses the latest 22.3.x. The recommended floor is 22.2.0: custom edges are components hosted inside SVG, and the fix that gives dynamically created components the SVG namespace shipped in 22.1.4. Angular 23 is expected around June 2027; widen the range when it exists. The WP-010 spike confirms or raises the floor.

## D9 · Browsers

The upstream stylesheet relies on `light-dark()` and `color-scheme` for theming, which sets a floor of roughly Chrome 123, Firefox 120 and Safari 17.5 (all mid-2024). Recommended: the latest two versions of Chromium, Firefox and Safari, tested in CI through Playwright's Chromium, Firefox and WebKit. Supporting older browsers would mean maintaining a diverging stylesheet.

## D10 · Signing agent commits

The machine this plan was written on signs every commit (`commit.gpgsign`) with a passphrase-protected GPG key. An unattended agent cannot enter a passphrase, and the protocol forbids bypassing signing, so agents stall at their first commit until this is decided. The plan tooling follows whatever is configured: `tools/plan/claim.mjs` signs the claim commit when `commit.gpgsign` is on and claims nothing if signing fails.

- **A dedicated signing key for agents (recommended).** A separate key without a passphrase (GPG, or an SSH key with `gpg.format = ssh`), set in this repository's own configuration. Every commit stays signed, agent commits are distinguishable from yours, and your personal key is never used unattended.
- **Sign only what reaches `main`.** Turn signing off for this repository's agent branches and have the integrator sign each `--no-ff` merge. The signature then means "reviewed and merged". Not compatible with a host rule that requires every commit to be signed.
- **Your own key, attended.** Works only while someone is present to unlock the key, or while the gpg agent has it cached.

## Prerequisites on the development machine

Not decisions, but they block WP-000:

- **Node.** Angular 22 requires `^22.22.3 || ^24.15.0 || >=26.0.0`. The machine this plan was written on had 22.18.0.
- **TypeScript.** Angular 22 requires `>=6.0 <6.1`. npm's `latest` is 7.x; do not install it.
- **Git signing.** On the planning machine git could not find the configured signing key: it runs the `gpg` bundled with Git for Windows, while the key lives in the keyring of a separate GnuPG installation. Setting `gpg.program` to that installation's `gpg.exe` fixes it.
