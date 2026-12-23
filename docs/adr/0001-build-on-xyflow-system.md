# ADR-0001: Build on `@xyflow/system`, pinned exactly

Status: Superseded by [ADR-0011](0011-angular-native-engine.md). The repository owner decided D3 on 2026-12-23: xyflow is the reference, not a dependency · Date: 2026-12-05

> Kept for the record. It describes the option that was not chosen: wrapping `@xyflow/system`. Nothing below is in force.

## Context

React Flow, Svelte Flow and Vue Flow are thin layers over `@xyflow/system` (MIT), which implements pan/zoom, dragging, connections, resizing, minimap interaction, edge geometry, node adoption and change handling ([investigation](../research/xyflow-investigation.md)). The goal of this project is "the same flexibility as xyflow"; the surest way to behave like xyflow is to run the same code.

Against that: the package says it is "not intended for use with unrelated libraries", has no API documentation and no stability promise, and broke compatibility at 1.0.0 in November 2026. Three small community Angular ports were stranded on pre-1.0 versions.

## Decision

Depend on `@xyflow/system` at an exact version (currently 1.0.1) and pass `lib: 'angular'`. Wrap each engine class in exactly one place. Track upstream with tooling (WP-004) that maps any upstream change to the work packages it affects. Keep the upstream copyright notice.

## Consequences

- Behavioural parity is mostly inherited, and the upstream end-to-end suite can referee the rest.
- The code base is a fraction of a from-scratch implementation.
- Upgrades are deliberate: bump the pin, run the drift report, run the parity suite.
- The DOM contract of the engine (class names, data attributes) becomes our DOM contract.
- The engine brings d3-zoom, d3-drag, d3-selection and d3-interpolate, and reads `process.env.NODE_ENV`, which the build must define.

## Alternatives considered

- **Vendor a copy.** Same behaviour, full control, manual merges forever. Kept as the fallback; the licence allows it.
- **Own engine** (as ngx-vflow, Foblex Flow and ng-diagram did). Years of edge cases to rediscover and no way to claim parity.
- **Wrap `@xyflow/react`** (as ngx-xyflow does). Ships React, cannot host Angular edges, panels or portals properly.
