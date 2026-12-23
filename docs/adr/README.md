# Architecture decision records

Short records of decisions that are expensive to change. One file per decision, numbered, never deleted: a decision that is replaced gets status "Superseded by ADR-xxxx".

| Status | Meaning |
|---|---|
| Accepted | In force. Changing it needs a new ADR. |
| Provisional | The intended design. A named wave 0 spike must confirm it before WP-001 freezes the contracts; the spike's proposed ADR replaces or confirms this one. |
| Awaiting owner | Recommended, but the repository owner decides (see [plan/OPEN-DECISIONS.md](../../plan/OPEN-DECISIONS.md)). |

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-build-on-xyflow-system.md) | Build on `@xyflow/system`, pinned exactly | Superseded by ADR-0011 |
| [0002](0002-signals-only-zoneless.md) | Angular 22+, zoneless, signals only | Accepted |
| [0003](0003-store-services-and-keyed-signals.md) | Store as per-flow services with keyed signals | Superseded by ADR-0013 |
| [0004](0004-custom-type-hosting.md) | Custom nodes and edges as components or templates; edges in the SVG namespace | Provisional (WP-010) |
| [0005](0005-portals.md) | Portals as a template registry, never moved DOM | Provisional (WP-011) |
| [0006](0006-state-modes.md) | Explicit state modes; changesets before apply | Accepted |
| [0007](0007-renderer-seam.md) | A renderer seam; GPU for drawing, WASM for compute | Provisional (WP-014) |
| [0008](0008-server-rendering.md) | Server rendering from signals; input and measurement attach after hydration | Accepted |
| [0009](0009-contract-first-parallel-work.md) | Contract-first development with exclusive path ownership | Accepted |
| [0010](0010-naming.md) | Naming and API mapping conventions | Accepted |
| [0011](0011-angular-native-engine.md) | An Angular-native engine; xyflow is the reference, not a dependency | Accepted (owner, D3) |
| [0012](0012-three-layers.md) | Three layers in three packages: kernel, primitives, kit | Accepted; the package split awaits the owner (D12) |
| [0013](0013-entity-signal-store.md) | A signal per entity; derived geometry and end points | Provisional (WP-012) |
| [0014](0014-input-pipeline-and-gestures.md) | One input pipeline per flow, with pluggable gestures | Provisional (WP-015, WP-016) |
| [0015](0015-commands-transactions-interceptors.md) | One write path: commands, transactions, interceptors and guards | Accepted; types frozen by WP-001 |
| [0016](0016-two-authoring-modes.md) | Two authoring modes on one runtime: data-driven and declarative | Accepted |
| [0017](0017-agent-tools.md) | Agents are first-class users: one tool catalogue, a thin adapter per protocol (WebMCP, AG-UI, A2UI) | Accepted for the model; the WebMCP binding is Provisional (WP-017) |
| [0018](0018-library-builds.md) | How the packages are built and tested | Accepted |

Read them in this order to understand the design: 0011 (why an engine of our own), 0012 (the layers), 0013 (state), 0014 (input), 0015 (writes), 0016 (authoring), 0017 (agents). The vocabulary they fix is collected in the [glossary](../architecture/glossary.md).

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
