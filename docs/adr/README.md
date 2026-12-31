# Architecture decision records

Short records of decisions that are expensive to change. One file per decision, numbered, never deleted: a decision that is replaced gets status "Superseded by ADR-xxxx".

| Status | Meaning |
|---|---|
| Accepted | In force. Changing it needs a new ADR. |
| Provisional | The intended design. A named spike must confirm it; the proposal of the spike replaces or confirms this one. None is provisional now. |
| Awaiting owner | Recommended, but the repository owner decides (see [plan/OPEN-DECISIONS.md](../../plan/OPEN-DECISIONS.md)). |

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-build-on-xyflow-system.md) | Build on `@xyflow/system`, pinned exactly | Superseded by ADR-0011 |
| [0002](0002-signals-only-zoneless.md) | Angular 22+, zoneless, signals only | Accepted |
| [0003](0003-store-services-and-keyed-signals.md) | Store as per-flow services with keyed signals | Superseded by ADR-0013 |
| [0004](0004-custom-type-hosting.md) | Custom nodes and edges as components or templates; edges in the SVG namespace | Accepted (ADR-0019) |
| [0005](0005-portals.md) | Portals as a template registry, never moved DOM | Accepted (ADR-0020) |
| [0006](0006-state-modes.md) | Explicit state modes; changesets before apply | Accepted |
| [0007](0007-renderer-seam.md) | A renderer seam; GPU for drawing, WASM for compute | Accepted, amended by ADR-0023 |
| [0008](0008-server-rendering.md) | Server rendering from signals; input and measurement attach after hydration | Accepted |
| [0009](0009-contract-first-parallel-work.md) | Contract-first development with exclusive path ownership | Accepted |
| [0010](0010-naming.md) | Naming and API mapping conventions | Accepted |
| [0011](0011-angular-native-engine.md) | An Angular-native engine; xyflow is the reference, not a dependency | Accepted (owner, D3) |
| [0012](0012-three-layers.md) | Three layers in three packages: kernel, primitives, kit | Accepted |
| [0013](0013-entity-signal-store.md) | A signal per entity; derived geometry and end points | Accepted (ADR-0021) |
| [0014](0014-input-pipeline-and-gestures.md) | One input pipeline per flow, with pluggable gestures | Accepted (ADR-0024, ADR-0025) |
| [0015](0015-commands-transactions-interceptors.md) | One write path: commands, transactions, interceptors and guards | Accepted |
| [0016](0016-two-authoring-modes.md) | Two authoring modes on one runtime: data-driven and declarative | Accepted |
| [0017](0017-agent-tools.md) | Agents are first-class users: one tool catalogue, a thin adapter per protocol (WebMCP, AG-UI, A2UI) | Accepted (ADR-0026) |
| [0018](0018-library-builds.md) | How the packages are built and tested | Accepted |
| [0019](0019-custom-type-context.md) | Custom types are components or templates, fed by context signals | Accepted |
| [0020](0020-portal-registry.md) | Portals are a flow-scoped, append-only registry of templates | Accepted |
| [0021](0021-entity-store-rules.md) | One signal per entity: the rules of the store | Accepted |
| [0022](0022-test-infrastructure.md) | Test layers, what the upstream suite assumes, and the flake policy | Accepted |
| [0023](0023-edge-layer.md) | The edge layer draws, the primitives hit-test, WASM only computes | Accepted |
| [0024](0024-pan-zoom-math.md) | Pan and zoom on our own transform math | Accepted |
| [0025](0025-input-rules.md) | Input pipeline and gesture arbitration: the rules | Accepted |
| [0026](0026-agent-tool-contract.md) | The tool contract, the WebMCP binding and what the adapters require | Accepted |
| [0027](0027-resize-differences.md) | Where a resize differs from upstream: nothing moves that the user did not move | Accepted |
| [0028](0028-refresh-of-custom-views.md) | What refreshes the views of all nodes, and how to avoid it | Accepted |
| [0029](0029-press-without-resize.md) | A press on a resize control that changes nothing writes nothing | Accepted |
| [0030](0030-conformance-deviations.md) | Where the same input leads to something else than in React Flow | Accepted |
| [0031](0031-when-both-write.md) | When the application and the flow both write an array, neither write is lost | Accepted |
| [0032](0032-one-writer-per-flow.md) | One writer per flow writes the elements of nodes and edges | Accepted |
| [0033](0033-deviations-from-upstream.md) | Deviations from upstream that have no decision of their own | Accepted |
| [0034](0034-no-xl-mode.md) | No separate mode for a hundred thousand nodes; its parts go into the library | Accepted |
| [0035](0035-carried-nodes.md) | A node that a drag only carries along has an element in view only | Accepted |
| [0036](0036-agents-and-looks.md) | An agent decides how a diagram looks, within a list of harmless properties | Accepted (owner) |
| [0037](0037-agents-and-the-canvas.md) | An agent sets up the canvas like the author of the template | Accepted (owner) |
| [0038](0038-full-access.md) | An agent gets what a developer has, when the application says so | Accepted (owner) |
| [0039](0039-agent-code.md) | An application may let an agent write code | Accepted (owner) |

Read them in this order to understand the design: 0011 (why an engine of our own), 0012 (the layers), 0013 (state), 0014 (input), 0015 (writes), 0016 (authoring), 0017 (agents). ADR-0019 to ADR-0035 hold the rules and the measurements behind them; read the one your work package depends on. The vocabulary they fix is collected in the [glossary](../architecture/glossary.md).

## Proposing a decision

A work package that needs a decision writes `docs/adr/proposed/WP-xxx-<topic>.md` using the format below. The integrator accepts it (moving it here with the next number) or declines it with a reason.

```markdown
# ADR-NNNN: <decision in a few words>

Status: <Accepted | Provisional | Awaiting owner | Superseded by ADR-xxxx> · Date: <YYYY-MM-DD>

## Context
<The forces at play. Facts, with sources.>

## Decision
<What we do.>

## Consequences
<What becomes easier, what becomes harder, what we must now maintain.>

## Alternatives considered
<Each with the reason it lost.>
```
