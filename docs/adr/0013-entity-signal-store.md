# ADR-0013: A signal per entity; the diagram's dependencies are the signal graph

Status: Accepted, confirmed by [ADR-0021](0021-entity-store-rules.md) (WP-012) · Date: 2026-12-23 · Supersedes [ADR-0003](0003-store-services-and-keyed-signals.md)

## Context

xyflow turns the application's node array into an internal lookup with `adoptUserNodes`: one pass that copies every node into a mutable "internal node", resolves parents, absolute positions and z-order, and reports which ids changed. React Flow 13 then needs a pub/sub keyed by id so that one moving node re-renders one component. Edge positions are recomputed by whoever renders the edge.

In Angular the same problem has a native answer. A `computed` already is "a value that is recalculated only when what it read has changed, and only if somebody needs it". If each node is a signal and each derived fact is a `computed`, incremental update, laziness and per-element rendering are not features to build; they are what the platform does.

Constraints from Angular 22 ([platform research](../research/angular-platform.md)):

- A component view shares one reactive consumer with its embedded views, so only a separate component or directive is a reactivity boundary.
- Signals may not be written inside `computed` or while a template executes.
- A `computed` that recalculates to an equal value does not notify its consumers.
- Input bindings reach a component during change detection, not when the parent writes its signal.

## Decision

**State is a set of services per flow**, each behind an abstract contract in the primitives package: `FlowOptions`, `FlowEvents`, `FlowCommands`, `FlowTransactions`, `NodesState`, `EdgesState`, `ViewportState`, `ConnectionState`, `SelectionState`, `InteractionState`, `Keymap`. A flow adopts the nearest unclaimed `<wl-flow-provider>` scope or creates its own; nested flows are isolated.

**One signal per entity.** `NodesState` and `EdgesState` keep a map from id to an entity record. Reading a record is always by id and always through a signal:

| Signal | Changes when | Read by |
|---|---|---|
| `ids` | A node is added, removed or reordered | The renderer's `@for` |
| `node(id)` | That node's own data changes | Its wrapper, `injectNode(id)` |
| `geometry(id)`: absolute position, size, bounds, z | That node moves or resizes, or an ancestor does | Its wrapper, its edges, the spatial service |
| `handles(id)` | Its handles are declared, measured or removed | Edges connected to it, the connect gesture |
| `endpoints(edgeId)` | One of its two nodes' geometry or handles changes | Its edge view |
| `connections(nodeId, handle?)` | An edge at that node or handle is added, removed or reconnected | `injectNodeConnections()` |
| `selectedIds` of the nodes and of the edges | The selection changes | Selection UI, commands |
| `visibleNodeIds`, `visibleEdgeIds` | The viewport or the affected bounds change (when culling is on) | The renderers |

`geometry`, `endpoints` and the visible sets are `computed` values that call pure kernel functions (`resolveNodeGeometry`, `resolveEdgeEndpoints`). A child's geometry reads its parent's, so moving a parent invalidates exactly its subtree and the edges attached to it, lazily. Nothing is "adopted" and nothing is scanned.

**Field-level signals for consumers.** The node and edge contexts expose one `computed` per field (`data`, `selected`, `dragging`, ...) with reference equality, so a custom node that shows `data` does not re-execute while it is dragged.

**Entities come from sources.** The store does not care where an entity is defined, only that a source provides a signal to read and a function to apply a change:

- the **array source** of the compatible component reconciles `[(nodes)]` and `[(edges)]` into entity signals by id and reference, and rebuilds the array for the write-back;
- a **directive source** defines one entity from the inputs of an `wlNode` or `wlEdge` in the application's own template, and applies changes by setting that directive's models ([ADR-0016](0016-two-authoring-modes.md)).

**What the application supplies is authoritative; what the browser measures is runtime state.** `position`, `data`, `selected`, `width`, `height` belong to the entity. Measured size and measured handle positions are kept by the runtime per id and survive the application replacing its array. They are mirrored into `node.measured` on the way out and reported as dimension changes for compatibility, but the flow never depends on the application echoing them back. This removes by construction the race upstream covers with `measurement-race.spec.ts`.

**One write path.** Every mutation goes through `FlowTransactions` ([ADR-0015](0015-commands-transactions-interceptors.md)), which applies changes to entity signals synchronously. Reads after a write in the same task are consistent: programmatic reads reconcile a pending array input on demand instead of waiting for change detection.

**Indexes are maintained by the write path, not derived by scanning**: the connection index, the selection sets, the parent-to-children index and the dirty set of the spatial index.

## Consequences

- Moving one node among ten thousand re-executes that node's wrapper and the views of its edges; the cost is independent of graph size.
- Culling is natural: a `computed` nobody reads is never evaluated, so off-screen nodes cost memory, not time.
- Server rendering uses the same signals with declared sizes; there is no separate "initial" code path.
- More objects than a plain lookup: several signals per entity. At 50k nodes with everything rendered it is about 135 MB, measured by the spike.
- Reconciling an array input into entity signals is a deliberate, documented effect: it synchronises signals with a keyed structure, which `computed` cannot express. It is the only place the quality standard's "no effect that copies state" rule is waived.

## Settled by the spike

A signal per entity is the only design of the three that is both lazy and independent of the size of the graph: 0.004 ms per frame for one dragged node at 50k, against 72 ms for one array signal. The array is reconciled when the input is delivered, in one effect, and on demand before an imperative read or write. Write-back costs 0.55 ms at 50k and needs no deferral. The spatial service takes the written ids and expands them to descendants when it is asked. Measurements, rules and the two points decided by WP-001 (writes in controlled mode, reordering): [ADR-0021](0021-entity-store-rules.md).

## Alternatives considered

- **One signal holding the array, a `computed` per id.** No reconciliation effect, but every live per-id `computed` re-evaluates on every change: linear in the number of rendered nodes per pointer move.
- **Mutable internal records with version counters** (the xyflow model with keyed signals). Less memory, but derived values must be invalidated by hand, and the kernel would have to own mutable state.
- **A third-party store.** A dependency and an opinion forced on every consumer; supported from the outside through controlled mode and adapters.
