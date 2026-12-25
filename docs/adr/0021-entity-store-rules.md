# ADR-0021: One signal per entity: the rules of the store

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-012, confirms and completes [ADR-0013](0013-entity-signal-store.md)

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

Names, where the text below differs:

| Below | Frozen as |
|---|---|
| `reconcile`, `snapshot` | `connectArray(source)`, which returns an `ArrayBinding` with `sync()` and `destroy()`; `list()` reads the array |
| `attach(id, source)`, `sourceChanged`, `detach` | `attach(source)`, which returns the function that detaches |
| `live(meta)`, `end()` | `begin(meta)`, then `update`, `commit` or `rollback` |
| `selectedNodeIds`, `selectedEdgeIds` | `selectedIds` of `NodesState` and of `EdgesState` |
| `spatialEpoch`, `drainDirty()` | `geometryEpoch`, `takeChangedIds()` |

The two points the spike left open:

1. **Writes in controlled mode.** A changeset is emitted and nothing is applied, so a read after a write returns what the application has set. The flow keeps no pending state of its own: it could not know whether the application accepts it. Writes compose in two ways instead. Every write is emitted as the **smallest change** that says it (`updateNode` emits the fields that differ, not the whole node), so two writes to different fields add up when the application applies them in order. And **inside `transact()` a read sees the writes before it, in every state mode**, so an updater that depends on an earlier write belongs there. React Flow's queue does the same for the calls of one batch, implicitly.
2. **Reordering.** `setNodes` and `setEdges` take the order of the array they are given. A transaction carries it as `nodeOrder` and `edgeOrder`, beside the changes and in the inverse, and `orderElements` of the kernel applies it. It is not a change type: upstream has none, and an application that forwards `(nodeChanges)` to code written for xyflow must not meet an unknown one. A controlled application therefore orders its own array.

Also settled:

- **Undo of a field that was not there** (found by WP-022). An `update` change can name fields to remove (`unset`), and the inverse of a write that added a field uses it. Undo no longer replaces the node, so a change somebody else made to another field in between survives.
- **Write-back** happens at most once per frame while a transaction is live, and at its commit.
- **Directive source.** An entity exists as long as its directive. `position`, `selected`, `width` and `height` of a node and `selected` of an edge are written to the directive; an `add`, a `remove` and every other change reach the application through the changeset only. `arrayConnected` tells which of the two a flow has, and `NodesState.isDeclared(id)` which of the two a node is.

## Context

ADR-0013 was provisional until measured. `spikes/012-entity-store` implements three designs behind one interface: (a) a signal per entity with geometry as a `computed` chained to the parent, (b) one array signal with a `computed` per id, (c) plain records with a version signal per id and derived values worked out by the write path.

```sh
node spikes/012-entity-store/bench/run.mjs
ng test spike --include="012-entity-store/**/*.spec.ts"
```

## Decision

**Freeze design (a).** It is the only one that is both independent of graph size and lazy. (b) is linear in graph size per pointer move and misses the frame budget at 50k. (c) saves memory but computes whole subtrees that nobody looks at and invalidates by hand.

## Measurements

Node 24.22.2, i9-10900KF, `ngDevMode=false`, one edge per node, one `createWatch` consumer per rendered entity (about 2.0 KB per node with its edge in every design; included in "rendered"). Other work ran on the machine; treat differences under 20% as noise.

Memory, bytes per node with its edge (the application's own objects excluded):

| nodes | (a) loaded / rendered | (b) loaded / rendered | (c) loaded / rendered |
|---|---|---|---|
| 1k | 1349 / 5056 | 113 / 4358 | 1366 / 3601 |
| 10k | 1264 / 4771 | 141 / 4219 | 1287 / 3458 |
| 50k | 1201 / 4697 | 111 / 4141 | 1249 / 3413 |

At 50k everything rendered, (a) holds about 235 MB of heap, 135 MB of it the library's (the rest is one watcher per view).

Load, replace (all new objects) and clear, ms, every entity rendered:

| nodes | (a) | (b) | (c) |
|---|---|---|---|
| 1k | 8 / 8 / 4 | 6 / 5 / 5 | 6 / 5 / 1 |
| 10k | 49 / 39 / 46 | 36 / 44 / 38 | 42 / 29 / 17 |
| 50k | 286 / 169 / 198 | 241 / 174 / 217 | 162 / 190 / 58 |

Drag frame, ms, median, every entity rendered (1 node / 100 nodes / parent with 1000 children; at 1k the parent has 999):

| nodes | (a) | (b) | (c) |
|---|---|---|---|
| 1k | 0.004 / 0.17 / 1.16 | 0.64 / 0.74 / 1.69 | 0.004 / 0.11 / 0.78 |
| 10k | 0.004 / 0.14 / 1.24 | 11.9 / 12.0 / 12.6 | 0.002 / 0.09 / 0.88 |
| 50k | 0.004 / 0.14 / 1.31 | 72 / 71 / 72 | 0.011 / 0.09 / 1.01 |

Drag frame, ms, 200 entities rendered (1 node / parent):

| nodes | (a) | (b) | (c) |
|---|---|---|---|
| 1k | 0.003 / 0.23 | 0.17 / 0.36 | 0.003 / 0.52 |
| 10k | 0.002 / 0.23 | 0.89 / 1.05 | 0.002 / 0.61 |
| 50k | 0.003 / 0.28 | 5.2 / 5.5 | 0.003 / 0.72 |

In real zoneless components (10k nodes and 10k edges all rendered, jsdom, development build), one dragged node costs 0.6 to 1.1 ms per change detection for (a), 0.5 to 0.7 ms for (c) and 29 to 31 ms for (b). For (a) the store is 0.004 ms of it: the rest is Angular walking 20k embedded views, which only culling reduces.

Array source and write path, design (a), ms:

| nodes | write-back array | reconcile, one entry changed | transaction, 1 node (direct write) | transaction, 100 nodes (direct write) |
|---|---|---|---|---|
| 1k | 0.012 | 0.018 | 0.0019 (0.0006) | 0.063 (0.032) |
| 10k | 0.097 | 0.17 | 0.0019 (0.0006) | 0.063 (0.031) |
| 50k | 0.55 | 0.91 | 0.0022 (0.0006) | 0.064 (0.030) |

A transaction here is two guards, two interceptors, one subscriber, apply and inverse. At 60 writes a second, 100 dragged nodes cost under 0.4% of the frame.

## Contract shape for WP-001

Reads are reactive methods, not signals handed out per id: a `computed` or a template that calls them depends on exactly what they read, and nothing is allocated for an id nobody asks about. Names follow ADR-0013.

```ts
/** A node or edge defined by something other than an array: the directive source. */
export interface EntitySource<T> {
  readonly read: Signal<T>;
  apply(next: T): void; // sets the directive's models
}

export abstract class NodesState<N extends Node = Node> {
  abstract readonly ids: Signal<readonly string[]>;
  abstract node(id: string): N | undefined;
  abstract geometry(id: string): NodeGeometry | undefined;
  /** Array source. `held`: ids of an open live transaction. */
  abstract reconcile(nodes: readonly N[], held?: ReadonlySet<string>): void;
  /** The array to write back. */
  abstract snapshot(): readonly N[];
  /** Directive source. */
  abstract attach(id: string, source: EntitySource<N>): void;
  abstract sourceChanged(id: string): void;
  abstract detach(id: string): void;
}
// EdgesState mirrors it and adds `endpoints(edgeId)`.

export abstract class FlowTransactions {
  /** Synchronous. Returns nothing when a guard refuses or the flow is controlled. */
  abstract commit(changes: readonly FlowChange[], meta: TransactionMeta): Committed | undefined;
  abstract live(meta: TransactionMeta): LiveTransaction; // update(changes), end(): one inverse
}
// Indexes: connections(nodeId), children(parentId), selectedNodeIds, selectedEdgeIds,
// spatialEpoch and drainDirty().
```

## Rules to adopt

1. **A slot per node id** holds the node's signal and lives while the node does or an edge or child refers to it. `geometry` and `endpoints` are created on first read, with value equality. No link signals are needed for parents or edge ends that arrive later, which matters because the declarative example of ADR-0016 declares edges first.
2. **The array source reconciles in three places**: `ngOnChanges` (on delivery, before the flow's template runs), one `effect` (for `model.set` through a view query), and on demand before an imperative read or write. On demand is skipped inside a reactive context (`assertNotInReactiveContext`), which then sees the current state. This replaces "a view effect" in ADR-0013.
3. **Keep the last array and the set of ids written since.** Without it a write-back cost 6.2 ms and a reconciliation 10.6 ms at 50k; with it 0.55 and 0.91 ms.
4. **Write back on every drag frame**, as upstream emits changes. Waiting for the end of a live transaction is safe if reconciliation is given the held ids (tested: a node pushed mid-drag appears, the dragged one does not jump back), but it is not needed for performance.
5. **The echo is free.** The flow remembers the array it wrote back; no identity snapshot, queue or microtask is needed, unlike upstream.
6. **`controlled` is an input** (`booleanAttribute`), never inferred from listeners.
7. **The directive source reports its own writes**: `ngOnChanges` for delivered inputs, `model.subscribe` for local `set`. No effect per entity. A change the models cannot express (`data`, `replace`, `remove`) can only reach the application through the changeset.
8. **Duplicate ids**: the first directive wins, later ones queue and take over when it goes; report after rendering, because order within a replacement is Angular's business (observed: destroy, then create). Teardown follows template order, so an edge may outlive its node and then has no end points.
9. **Indexes follow the write path.** The spatial dirty set records only written ids and expands to descendants when drained, so moving a parent is O(1) until queried.

## Limits to document

- A child component cannot see a parent's signal before change detection delivers it. A flow write made in between wins in `[(nodes)]` mode, including an updater function, which was given the flow's older state. In `[nodes]` mode the parent's array replaces the state when it arrives.
- In controlled mode a write applies nothing, so a read in the same task returns the old state, and a second write is built on it. React Flow queues these calls; WP-001 should decide whether `setNodes`/`updateNode` compose from the pending changeset in this mode.
- A new order in `setNodes` is not expressible as change types (nor upstream); the apply step must take the order from the array. The spike's `setNodes` does not.

## Alternatives considered

- **(b) one array signal.** Least memory while nothing is rendered (0.1 KB); 12 ms per frame at 10k with everything rendered, 72 ms at 50k, 5 ms even with 200 rendered.
- **(c) version signals.** About 1.3 KB less per rendered node with its edge and slightly faster when everything is rendered; twice as slow as (a) for a culled parent drag, computes 1001 geometries for a parent with 1000 unrendered children, and every new derived fact needs hand-written invalidation.
