# ADR-0009: Contract-first development with exclusive path ownership

Status: Accepted · Date: 2026-12-05

## Context

The library is to be built by many agents working at the same time. Agents do not coordinate informally: two of them editing one file, or one of them "quickly fixing" a neighbour's code, produces merge conflicts and silent regressions. The usual shared files of a library (the public barrel, the root component, route tables, the changelog, the lockfile) are where such collisions concentrate.

## Decision

The plan is data, and the rules are checked by scripts ([plan/PROTOCOL.md](../../plan/PROTOCOL.md)).

1. **A manifest of work packages** (`plan/manifest/**`) states, for each one: dependencies, the paths it owns, deliverables, acceptance criteria and upstream references. Briefs, the board and the parity matrix are generated from it.
2. **Exclusive path ownership.** Two work packages may own overlapping paths only if one is a transitive dependency of the other, so they can never be in progress together. `tools/plan/validate.mjs` fails on any other overlap; `tools/plan/check-ownership.mjs` fails a branch that touches a file outside its paths.
3. **Contracts before features.** One integrator work package (WP-001) creates every type, token and abstract service, the root component with its final template, the public barrel, and a stub for every component and service at its final path. After that these files are integrator-only, and features are written against contracts, never against each other.
4. **No shared append-only files.** Barrels are per directory; registries are generated; reports, change requests, proposed ADRs, changesets and parity lists are one file per work package in drop directories.
5. **Branch as lock.** A work package is claimed by creating its branch with a create-only ref update. It is done when its report is on `main`. There is no status file to edit.
6. **A single writer to `main`.** The integrator merges one work package at a time after a rebase and all gates.
7. **Interface change requests** are the only way to change something outside one's paths, including dependencies.
8. **Wave 0 spikes before the freeze.** The riskiest assumptions (dynamic hosting in SVG, portals under hydration, keyed reactivity, test infrastructure, the renderer seam) are tested in throwaway code first, and their findings shape the contracts.
9. **A serial stabilisation lane** (WP-310 to WP-313) is the only place for cross-cutting changes after features land.

## Consequences

- Any number of agents can work at once, limited by the dependency graph and by integrator throughput, not by luck.
- Contracts must be designed up front, and a wrong contract costs a change request and a round of rebases. The spikes and a fast lane for small requests keep that cost down.
- The integrator is a bottleneck by design; the plan's critical path runs through WP-000 and WP-001.
- Some duplication is accepted: a helper needed by two features that is not in `utils/` is requested, not shared ad hoc.
- The plan itself needs maintenance: the manifest is the single source and is validated on every change.

## Alternatives considered

- **Feature branches with ordinary code review.** Works for people who talk to each other; conflicts are found at merge time, after the work is done.
- **A locking service or a shared task board.** External state that can disagree with the repository. Git already provides an atomic lock and a history.
- **One package per feature.** Removes file collisions but multiplies build and release work, and the public API of a flow library does not split that way.
- **Sequential development.** No collisions and no parallelism.
