# ADR-0003: Store as per-flow services with keyed signals

Status: Superseded by [ADR-0013](0013-entity-signal-store.md) · Date: 2026-12-05

> Kept for the record. It assumed the upstream engine, which mutates lookup maps and reports the ids it touched. With an engine of our own the entities themselves are signals. Nothing below is in force.

## Context

React Flow 13 replaced its single store with six stores (options, viewport, connection, nodes, edges, selection) and a pub/sub keyed by element id, so that one moving node re-renders one component. The engine supports this: `adoptUserNodes` and `updateConnectionLookup` return the set of ids they changed.

Angular specifics ([platform research](../research/angular-platform.md)): a component view shares one reactive consumer with its embedded views, so only a separate component is a reactivity boundary; signals may not be written inside `computed`; a computed that re-evaluates to an equal value does not refresh templates.

## Decision

- The store is a set of services provided per flow, each behind an abstract contract in `contracts/`: `FlowOptions`, `FlowEvents`, `ChangeDispatcher`, `NodesState`, `EdgesState`, `ViewportState`, `ConnectionState`, `SelectionState`, `KeyboardState`, plus command services that span several of them.
- Node and edge states expose **per-id signals** fed by the changed-id sets from the engine, in addition to array-level signals.
- One wrapper component per node and one per edge; each reads only its own per-id signals.
- All mutations go through `ChangeDispatcher`, which batches, emits changesets, applies by mode and then triggers adoption. Adoption is an explicit step with a synchronous `ensureAdopted()` for read-after-write, never a side effect of a `computed`.
- A flow adopts the nearest unclaimed `<af-flow-provider>` scope or creates its own store; nested flows are isolated.

## Consequences

- Each state service is an independently ownable directory, which is what lets WP-101, WP-102 and WP-103 run in parallel.
- Contracts can be faked, so features are testable in isolation; a shared contract test suite keeps fakes and defaults aligned.
- More moving parts than one store; the wiring lives in one frozen file.

## To be settled by the spike

The exact representation of per-id reactivity (a writable signal per element, version counters, or computeds over one array signal), measured at 1k, 10k and 50k elements; whether pointer-driven writes are coalesced per frame; the render-hook phases for measure and update.

## Alternatives considered

- **One signal holding all nodes.** Simple, but every node view depends on the array and re-executes on any change.
- **A third-party store (NgRx SignalStore).** Good for applications, wrong for a library: a dependency and an opinion forced on every consumer. It is supported from the outside through controlled mode.
