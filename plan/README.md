# The plan

This directory is the development plan for the library: what gets built, in which order, by whom, and which files each piece of work may touch.

| File | What it is | Edited by |
|---|---|---|
| [`manifest.mjs`](manifest.mjs) and [`manifest/`](manifest) | **The single source of truth**: project facts, waves, milestones, 71 work packages (dependencies, owned paths, deliverables, acceptance), and the parity matrix | integrator |
| [`PROTOCOL.md`](PROTOCOL.md) | The rules that let many agents work at once without collisions, and the Definition of Done | integrator |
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
node tools/plan/render.mjs                # regenerate briefs, board, parity matrix
node --test "tools/plan/*.test.mjs"       # tests of the plan tooling itself
```

The tooling tests include an end-to-end run of claim, worktree, ownership check, merge and unblocking in a temporary git repository with its own configuration; they do not touch this repository or your git identity.

`validate --upstream` proves more than internal consistency. Against a checkout of xyflow at the pinned commit it verifies every upstream path a brief links, every upstream test title a brief promises to turn green, that every upstream example is assigned exactly once, and that the parity matrix lists exactly the flow props, instance methods and hooks that `@xyflow/react` exports. When upstream adds a prop, validation fails until the matrix has a row for it.

## How the work is shaped

- **Wave 0 · Foundation** is deliberately narrow. One integrator step creates the workspace, seven agents run risk spikes and tooling in parallel, then one integrator step freezes the contracts. Nothing else starts before that freeze, because the freeze is what makes everything after it parallel.
- **Waves 1 to 3** build the library in directories that never overlap. Each work package replaces stubs in its own directories.
- **Wave 4** proves it: server rendering, performance, accessibility, documentation, schematics and the example gallery.
- **Wave 5** is a serial lane with permission to touch all of core. It turns every suite green and blocking, then releases 1.0.
- **Wave 6** goes beyond xyflow: plugins, layout, routing, collaboration, Canvas and WebGL renderers, WASM compute. It can start as soon as the composition API (WP-170) is merged.

Start with [PROTOCOL.md](PROTOCOL.md), then [BOARD.md](BOARD.md).
