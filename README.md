# Wireloom

A library for building node-based editors and interactive diagrams in Angular, with the capabilities of [React Flow and Svelte Flow](https://github.com/xyflow/xyflow), built natively for Angular, and more.

- **Angular 22+ only.** Zoneless, signals everywhere, standalone, `inject()`.
- **An engine of its own.** xyflow is the reference for behaviour, data shapes and tests; it is not a dependency. Geometry, graph logic, edge paths, viewport math and every interaction live in a pure TypeScript kernel without DOM, Angular or d3.
- **Signals as the model.** Every node and edge is a signal; absolute positions, z-order and edge end points are computed values. Moving one node re-renders that node and its edges, nothing else.
- **Two ways to author a flow.** Data-driven, `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />`, as in React Flow. Or declarative, with `wlNode`, `wlHandle` and `wlEdge` directives on your own elements in your own template.
- **Open at every seam.** Gestures, commands, key bindings, guards, change interceptors, drag modifiers, edge path functions and the spatial index are all provided through Angular's dependency injection and can be replaced.
- **Server rendering and hydration** as a first-class requirement: the same code path renders nodes, edges and a fitted viewport on the server.
- **A composition API**: every hook of React Flow as an `inject…()` function, and every behaviour as a standalone directive you can compose with `hostDirectives`.
- **Usable by AI agents.** Every action is a self-describing command, so it is also a tool: validated input, the same guards as a gesture, one undoable step. First-class [WebMCP](docs/adr/0017-agent-tools.md) support registers the tools of a flow with the browser; adapters for AG-UI and A2UI serve an application's own agent and let an agent answer with a diagram. Off until the application switches it on.
- **Beyond parity**: undo/redo, clipboard, helper lines, layout, edge routing, collaboration, devtools, and optional Canvas/WebGL renderers and WASM compute for very large graphs.

## Install

A release candidate of 1.0.0 is on npm. In an Angular 22.2 or later application:

```sh
ng add @wireloom/core@next
```

Until 1.0.0 is out, every package needs the `@next`: without it npm installs an empty placeholder.
[Getting started](docs/guides/getting-started.md) goes on from there. [Versions and deprecations](docs/guides/versioning.md) says what a version number promises.

| Package | What it is |
|---|---|
| `@wireloom/core` | `<wire-loom>` and its parts, the kit that matches React Flow |
| `@wireloom/primitives` | The runtime and the headless directives |
| `@wireloom/kernel` | The engine in plain TypeScript, without Angular |

## Working on it

```sh
pnpm install --frozen-lockfile   # Node from .node-version, pnpm 12
pnpm exec playwright install     # once, for browser and end-to-end tests
pnpm verify                      # every gate, the same as CI
```

## Where to look

| | |
|---|---|
| [docs/architecture/overview.md](docs/architecture/overview.md) | Architecture: the three layers, state, input, the write path, rendering, server rendering |
| [docs/architecture/public-api.md](docs/architecture/public-api.md) | What using the library looks like, and where it deviates from xyflow |
| [docs/architecture/glossary.md](docs/architecture/glossary.md) | Every name used by the design, in one place |
| [docs/architecture/beyond-parity.md](docs/architecture/beyond-parity.md) | Extensions, including Canvas/WebGL/WASM |
| [docs/adr/](docs/adr) | Architecture decisions; start with ADR-0011 to ADR-0017 |
| [plan/STORIES.md](plan/STORIES.md) | The stories: what users, application developers and extension authors get, by epic |
| [plan/BOARD.md](plan/BOARD.md) | Waves, milestones, what can run in parallel, the critical path, the dependency graph |
| [plan/PROTOCOL.md](plan/PROTOCOL.md) | How agents claim work and why they cannot collide |
| [plan/PARITY.md](plan/PARITY.md) | Every xyflow feature mapped to its Angular API and work package |
| [plan/OPEN-DECISIONS.md](plan/OPEN-DECISIONS.md) | Decisions made by and waiting for the repository owner |
| [plan/README.md](plan/README.md) | How the plan is organised and the commands to work with it |
| [docs/research/](docs/research) | What was investigated: the xyflow engine, Angular 22 platform facts, prior art, agent interfaces (WebMCP, AG-UI, A2UI) |
| [docs/standards/](docs/standards) | Code quality and testing standards |
| [RELEASING.md](RELEASING.md) | How a release is made, and what the owner sets up |
| [AGENTS.md](AGENTS.md) | Instructions every agent reads first |

## Quick start

```sh
node tools/plan/board.mjs                                   # live status of every work package
node tools/plan/board.mjs --ready                           # what can be claimed right now
node tools/plan/claim.mjs WP-xxx --as <name> --worktree     # claim one and get a private worktree
```

The plan tooling needs only Node and git.

## Relationship to xyflow

This is an independent project. It is not affiliated with or endorsed by xyflow (webkid GmbH) or by the Angular team, and it has nothing to do with Stardock's Wireloom, a tool for wireframes. It does not depend on any xyflow package. It ports behaviour, data shapes, algorithms and styles from `@xyflow/system`, `@xyflow/react`, `@xyflow/svelte` and `@xyflow/vue`, all MIT licensed, Copyright (c) 2019-2025 webkid GmbH, and it uses their published packages and test suite during development to prove that it behaves the same. This project is MIT licensed; see [LICENSE](LICENSE) and [NOTICE](NOTICE).
