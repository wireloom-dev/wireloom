# The plan

This directory is the development plan for the library: what gets built, in which order, by whom, and which files each piece of work may touch.

| File | What it is | Edited by |
|---|---|---|
| [`manifest.mjs`](manifest.mjs) and [`manifest/`](manifest) | **The single source of truth**: project facts, waves, milestones, the work packages (dependencies, owned paths, deliverables, acceptance), the epics and stories, and the parity matrix | integrator |
| [`PROTOCOL.md`](PROTOCOL.md) | The rules that let many agents work at once without collisions, and the Definition of Done | integrator |
| [`STORIES.md`](STORIES.md) and [`stories/`](stories) | The requirement layer: epics and user stories with acceptance criteria, each tied to its work package and to the upstream tests it promises | generated |
| [`BOARD.md`](BOARD.md) | Waves, parallelism profile, critical path, dependency graph | generated |
| [`PARITY.md`](PARITY.md) | Every xyflow feature, its Angular API and the work package that builds it | generated |
| [`work-packages/`](work-packages) | One self-contained brief per work package | generated |
| [`manifest.json`](manifest.json) | The manifest as JSON for tools that cannot import ES modules | generated |
| [`OPEN-DECISIONS.md`](OPEN-DECISIONS.md) | Decisions the repository owner still has to make, each with a recommended default | integrator |
| [`RISKS.md`](RISKS.md) | Risk register with the work package that retires each risk | integrator |
| [`reports/`](reports) | One completion report per finished work package; **a report on `main` is what "done" means** | each work package |
| [`icr/`](icr) | Interface change requests | each work package |

## Commands

The plan tooling is plain Node with no dependencies, so it works before the workspace exists.

```sh
node tools/plan/board.mjs                 # live status: done, claimed, ready, blocked
node tools/plan/board.mjs --ready         # what can be claimed right now
node tools/plan/board.mjs --icr           # open interface change requests
node tools/plan/claim.mjs WP-110 --as me --worktree     # integrator work packages need --integrator
node tools/plan/check-ownership.mjs       # did this branch stay inside its paths?
node tools/plan/validate.mjs              # is the plan consistent and collision-free?
node tools/plan/validate.mjs --upstream <xyflow checkout at the pinned commit>
node tools/plan/render.mjs                # regenerate briefs, stories, board, parity matrix
node --test "tools/plan/*.test.mjs"       # tests of the plan tooling itself
```

The tooling tests include an end-to-end run of claim, worktree, ownership check, merge and unblocking in a temporary git repository with its own configuration; they do not touch this repository or your git identity.

`validate --upstream` proves more than internal consistency. Against a checkout of xyflow at the pinned commit it verifies every upstream path a brief links, every upstream test title a brief promises to turn green, that every upstream example is assigned exactly once, and that the parity matrix lists exactly the flow props, instance methods and hooks that `@xyflow/react` exports. When upstream adds a prop, validation fails until the matrix has a row for it.

## How the work is shaped

Two layers describe the same work. A **story** says what somebody can do when a piece is done and how we will know; a **work package** says who builds it, in which files, after what. Every story belongs to one work package and every work package has stories, so a work package is done when its stories are met, with evidence in its report.

- **Wave 0 · Foundation** is deliberately narrow. One integrator step creates the workspace; the kernel data model, the test oracle and eight risk spikes run in parallel; then one integrator step freezes the contracts. Nothing in Angular starts before that freeze, because the freeze is what makes everything after it parallel.
- **Wave 1 · Engine kernel** is pure TypeScript: geometry, graph, changes, edge paths, viewport math, the spatial index, the interaction sessions and the tool schemas. Its first half needs only the kernel model and starts before the freeze; the interaction sessions and the tool schemas follow the freeze.
- **Wave 2 · Runtime** builds the per-flow services behind the frozen contracts: options, events, transactions, entity signals, input, clock, viewport, commands.
- **Wave 3 · Features** builds nodes, edges, handles, connections, selection, keyboard, the composition API, the declarative mode and the agent tools, each in directories that never overlap.
- **Wave 4 · Additional components**: background, controls, minimap, resizer, toolbars, the testing entry point.
- **Wave 5 · Proof**: server rendering, performance, accessibility, the conformance suite, documentation, schematics and the example gallery.
- **Wave 6 · Hardening** is a serial lane with permission to touch all of the libraries. It turns every suite green and blocking, then releases 1.0.
- **Wave 7 · Beyond parity**: plugins, layout, routing, collaboration, agent protocol adapters, Canvas and WebGL renderers, WASM compute. It can start as soon as the composition API (WP-170) is merged.

Start with [PROTOCOL.md](PROTOCOL.md), then [STORIES.md](STORIES.md) and [BOARD.md](BOARD.md). The names used everywhere are in the [glossary](../docs/architecture/glossary.md).
