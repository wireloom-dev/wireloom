# Angular Flow (working name)

A library for building node-based editors and interactive diagrams in Angular, with the flexibility of [React Flow and Svelte Flow](https://github.com/xyflow/xyflow), and more.

- **Angular 22+ only.** Zoneless, signals everywhere, standalone, `inject()`.
- **Same engine as xyflow.** Built on `@xyflow/system`, the framework-neutral core that React Flow, Svelte Flow and Vue Flow share, so pan/zoom, dragging, connecting, resizing and edge geometry behave identically. The upstream end-to-end suite runs against this library.
- **Server rendering and hydration** as a first-class requirement, not an afterthought.
- **A composition API**: every hook of React Flow as an `inject…()` function, and every behaviour as a standalone directive you can compose with `hostDirectives`.
- **Beyond parity**: undo/redo, clipboard, helper lines, layout, edge routing, collaboration, devtools, and optional Canvas/WebGL renderers and WASM compute for very large graphs.

## Status

**Planning scaffold.** This repository currently contains the investigated, validated development plan and the tooling that lets many agents execute it in parallel. There is no library code yet; the first work package (`WP-000`) creates the workspace.

## Where to look

| | |
|---|---|
| [plan/README.md](plan/README.md) | How the plan is organised and the commands to work with it |
| [plan/BOARD.md](plan/BOARD.md) | Waves, milestones, what can run in parallel, the critical path, the dependency graph |
| [plan/PROTOCOL.md](plan/PROTOCOL.md) | How agents claim work and why they cannot collide |
| [plan/PARITY.md](plan/PARITY.md) | Every xyflow feature mapped to its Angular API and work package |
| [plan/OPEN-DECISIONS.md](plan/OPEN-DECISIONS.md) | Decisions waiting for the repository owner |
| [docs/architecture/overview.md](docs/architecture/overview.md) | Architecture: layers, store, rendering, server rendering |
| [docs/architecture/public-api.md](docs/architecture/public-api.md) | What using the library looks like |
| [docs/architecture/beyond-parity.md](docs/architecture/beyond-parity.md) | Extensions, including Canvas/WebGL/WASM |
| [docs/research/](docs/research) | What was investigated: xyflow internals, Angular 22 platform facts, prior art |
| [docs/standards/](docs/standards) | Code quality and testing standards |
| [docs/adr/](docs/adr) | Architecture decisions |
| [AGENTS.md](AGENTS.md) | Instructions every agent reads first |

## Quick start

```sh
node tools/plan/board.mjs                                   # live status of every work package
node tools/plan/board.mjs --ready                           # what can be claimed right now
node tools/plan/claim.mjs WP-xxx --as <name> --worktree     # claim one and get a private worktree
```

The first step is `WP-000` (workspace bootstrap). It is an integrator work package: claim it with `--integrator`. Parallel agents start once it is merged. The plan tooling needs only Node and git.

## Relationship to xyflow

This is an independent project. It is not affiliated with or endorsed by xyflow (webkid GmbH) or by the Angular team. It depends on `@xyflow/system` and ports behaviour from `@xyflow/react`, `@xyflow/svelte` and `@xyflow/vue`, all MIT licensed, Copyright (c) 2019-2025 webkid GmbH. Naming, licence and attribution are open decisions; see [plan/OPEN-DECISIONS.md](plan/OPEN-DECISIONS.md).
