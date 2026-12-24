# WP-336: NgRx SignalStore, a layout library and an image exporter for the advanced examples

Status: declined
Requested by: agent-336 on 2026-12-24
Blocks: US-336-01 in part (the store is a stand-in)
Concerns: the root `package.json`, `pnpm-lock.yaml` (integrator)

## Need

Three examples are about using the flow with a library the workspace does not have:

| Page | Library | Stand-in |
|---|---|---|
| `advanced/external-state-signal-store` | `@ngrx/signals` | `flow-store.ts`: private state, `computed` reads, methods that change it |
| `advanced/layouting` | `@dagrejs/dagre` | `layered-layout.ts`: longest-path ranks, no crossing reduction, no cycles |
| `advanced/screenshot` | `html-to-image` | `picture.ts`: an SVG drawn from the document; no styles, custom nodes or handles |

## Smallest change that would work

The three as development dependencies of the workspace, at versions the integrator chooses. Each stand-in is one file
with the same inputs and outputs as the call that replaces it.

## Alternatives considered

Leaving the pages out: the story asks for them.

## Meanwhile

Each page says in its description or its file that it uses a stand-in.

## Outcome

Declined 2026-12-24. The owner wants new packages only where they are really necessary. The pages show how the flow is joined to such a library, and each stand-in has the inputs and outputs of the call that replaces it. A layout library comes with the layout extension, as an optional peer.
