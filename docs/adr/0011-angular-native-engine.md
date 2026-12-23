# ADR-0011: An Angular-native engine, with no runtime dependency on xyflow

Status: Accepted (repository owner, decision D3, 2026-12-23) · Date: 2026-12-23 · Supersedes [ADR-0001](0001-build-on-xyflow-system.md)

## Context

The first version of this plan put a fourth framework layer on top of `@xyflow/system`, the engine that React Flow, Svelte Flow and Vue Flow share. The owner rejected that: the three existing layers look alike because React, Svelte and Vue are alike, and Angular is not. The instruction is to read the xyflow source, understand what it does, and build an equivalent that is native to Angular and better designed as a system.

Reading the engine at the pinned commit ([engine internals](../research/xyflow-engine-internals.md)) shows why wrapping it would have fought Angular at every seam:

- **The DOM is the database.** Whether a handle accepts a connection is read from its CSS classes; opt-out areas are found with `closest('.nopan')`; the handle under the pointer comes from `elementFromPoint` and a `querySelector` on a composed id. Nothing of that exists on a server, and none of it is typed.
- **State lives twice.** d3-zoom keeps the transform on the element (`__zoom`) and the framework keeps the viewport in its store; the two are synchronised in both directions, with flags on synthetic events to tell the directions apart.
- **Behaviour objects are configured by replacing them.** `XYPanZoom.update()` receives eighteen options and rebuilds every handler whenever one changes. Signals make that unnecessary: an option is read when the event arrives.
- **One d3-drag instance per node**, mouse and touch handled as separate event families, a hand-written `requestAnimationFrame` loop in each behaviour, `setTimeout` to detect that a wheel gesture ended.
- **Full scans on hot paths.** Finding the closest handle walks every node on every pointer move; starting a drag walks every node; adopting user nodes rebuilds the lookups.
- **Logic that is not framework-specific is duplicated three times.** Selection rectangle, key handling, node and edge click rules, fit view, the delete flow and the viewport helpers are re-implemented in each framework package and have drifted apart.
- **The package is not offered to outsiders.** It says so, pins are exact in first-party packages, and 1.0.0 broke compatibility.

## Decision

Build our own engine. Nothing this library ships depends on `@xyflow/system`, `@xyflow/react`, `@xyflow/svelte`, `@xyflow/vue` or any d3 package.

**What we keep from xyflow, because it is what users know**

- The behaviour: every option, default, threshold and edge case, as inventoried from the source.
- The data shapes: `Node`, `Edge`, `Connection`, `Viewport`, change types, so application data and knowledge carry over.
- For the xyflow-compatible component only: the DOM and CSS contract (`angular-flow__*` classes exactly as upstream writes `react-flow__*`, the `--xy-*` custom properties, the data attributes). This is what lets the upstream end-to-end suite referee our implementation unchanged.
- The upstream Playwright suite as the definition of "behaves like xyflow".

**What we replace**

| xyflow | Here |
|---|---|
| Engine classes closed over DOM elements (`XYPanZoom`, `XYDrag`, `XYHandle`, `XYResizer`, `XYMinimap`) | A pure kernel (`@angular-flow/kernel`): geometry, graph, changes, edge paths, viewport math, spatial index and interaction sessions as functions of plain data. No DOM, no Angular, no dependency, time passed in as a value ([ADR-0012](0012-three-layers.md)) |
| d3-zoom, d3-drag, d3-selection, d3-interpolate | One input pipeline per flow on Pointer Events, with pluggable gesture recognisers ([ADR-0014](0014-input-pipeline-and-gestures.md)); our own transform, constraint and interpolation math |
| Internal node lookup rebuilt by `adoptUserNodes` | A signal per entity; absolute position, z-order and edge end points are `computed` values, so the signal graph is the dependency graph of the diagram ([ADR-0013](0013-entity-signal-store.md)) |
| Class names and data attributes as behavioural flags | A typed registry: handles, nodes and opt-out areas register themselves through directives. Class names are output for styling and tests, never input for logic |
| Callbacks collected per behaviour | One write path: commands, transactions, interceptors and guards that run in an injection context ([ADR-0015](0015-commands-transactions-interceptors.md)) |
| A component per framework that owns everything | Headless directives that applications can compose themselves, and the xyflow-compatible component built only from them ([ADR-0016](0016-two-authoring-modes.md)) |

**How we know it still behaves like xyflow**

1. The upstream Playwright suite runs unmodified against the compatible component, with the ratchet described in [testing.md](../standards/testing.md).
2. **Differential conformance.** Pure functions of the kernel are compared with the pinned upstream functions on generated inputs, and scripted interactions are compared between a React Flow reference page and ours. The xyflow packages are installed for this purpose only, as development dependencies of an isolated oracle workspace (`tools/oracle`, `apps/reference`); a lint rule forbids importing them anywhere else. Owner decision D11 can replace the live oracle with recorded golden files.
3. The behaviour inventory is the checklist for stories and acceptance criteria.

Where React Flow, Svelte Flow and Vue Flow disagree at the pin (they do: the default selection mode, whether edges inside the marquee are selectable by default, the order of the delete callbacks, several defaults of the additional components), **React Flow is the reference**, because the reference pages and the parity matrix are built on it. A difference we take from Svelte Flow or Vue Flow on purpose is listed in [public-api.md](../architecture/public-api.md).

**Licence.** xyflow is MIT, Copyright (c) 2019-2025 webkid GmbH. Where an algorithm is adapted from its source (edge paths, clamping rules, the stylesheet) the file says so in a header comment and the upstream notice ships in `NOTICE`. The smooth zoom interpolation and the extent constraint follow d3-interpolate and d3-zoom (ISC licence); where their code is adapted, their notices are attributed the same way, copied from the packages at the time of porting. Code from xyflow's paid "Pro" examples is never read or ported.

## Consequences

- We own every line that runs. No pin, no upstream breakage, no `process.env` shim, no d3 in the bundle.
- The library can do what the shared engine cannot: compute a complete first paint on the server, test interactions without a browser, accept new gestures from plugins, answer spatial queries from an index.
- The code base is larger than a wrapper: roughly the eight thousand lines of the upstream engine plus what the framework packages duplicate, rewritten and tested. The kernel is pure TypeScript and splits into work packages that run in parallel from the first day, before the Angular contracts are frozen.
- Parity is earned, not inherited. Edge cases upstream fixed over years must be found by the suite, the oracle and the inventory. This is the largest risk of the decision ([RISKS.md](../../plan/RISKS.md), R6).
- Upstream improvements arrive as a drift report that names the stories they touch, and are ported by hand.

## Alternatives considered

- **Depend on `@xyflow/system`** (ADR-0001). Smallest code base and inherited parity, but an Angular library whose core is a DOM-driven, d3-based object model that cannot run on the server, cannot be extended with new gestures, and belongs to someone who does not offer it for this use.
- **Vendor a copy of the engine.** Removes the supply risk and none of the design problems.
- **Fork and refactor the engine gradually.** Keeps d3 and the DOM coupling at the centre for a long time, and every refactoring step risks the parity that was the reason to fork.
- **Wrap `@xyflow/react`.** Ships React inside an Angular application and cannot host Angular templates in edges, panels or portals.
