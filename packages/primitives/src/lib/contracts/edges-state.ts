import type { Signal } from '@angular/core';
import type { Edge, EdgeChange, EdgeEndpoints, MarkerProps, NodeConnection } from '@wireloom/kernel';
import type {
  ArrayBinding,
  ArraySource,
  ElementUpdate,
  EntitySource,
  ListUpdate,
  NodeConnectionsQuery,
  Unregister,
  UpdateOptions,
} from '../types';

/**
 * The edges of a flow, one signal per edge and per derived value. Reading works as in `NodesState`.
 *
 * - **Invariant.** One id has one source. Edges and end points are immutable and keep their
 *   identity until their content changes. `edge` has the fields of `defaultEdgeOptions` filled in;
 *   `list` returns the objects of the application.
 * - **Updates.** Written by `FlowTransactions` only. End points follow the two nodes on the next
 *   read.
 * - **Server.** The same as in the browser. End points need the size and the handles of both nodes.
 */
export abstract class EdgesState {
  /** The ids in the order of the list. Changes when an edge is added, removed or moved in the list. */
  abstract readonly ids: Signal<readonly string[]>;
  /** The ids of the selected edges. */
  abstract readonly selectedIds: Signal<readonly string[]>;
  /** The markers the edges use, each once. */
  abstract readonly markers: Signal<readonly MarkerProps[]>;
  /**
   * Whether an array is connected. Without one the edges are the ones of the directives: an `add` and
   * a `remove` are emitted, and the edge comes or goes when the application changes its template.
   */
  abstract readonly arrayConnected: Signal<boolean>;
  /** Counts the changes to end points and to the set of edges. For the spatial index. */
  abstract readonly geometryEpoch: Signal<number>;
  /** Has another value after everything that may change how an edge is drawn, but for its nodes. For the `FlowWriter`. */
  abstract readonly writeEpoch: Signal<unknown>;

  /**
   * An edge with the default options filled in.
   *
   * @param id - the edge
   */
  abstract edge(id: string): Edge | undefined;
  /**
   * Where an edge starts and ends; `undefined` while a node or a handle is unknown.
   *
   * @param id - the edge
   */
  abstract endpoints(id: string): EdgeEndpoints | undefined;
  /**
   * The stacking order of an edge.
   *
   * @param id - the edge
   */
  abstract zIndex(id: string): number;
  /**
   * The connections of a node or of one of its handles.
   *
   * @param query - the node and the handle
   */
  abstract connections(query: NodeConnectionsQuery): readonly NodeConnection[];
  /** All edges in order, as the application has them. Follows every edge; read single ones where you can. */
  abstract list(): readonly Edge[];

  /**
   * Replaces the edges, as one transaction.
   *
   * @param edges - the new list, or a function of the current one
   */
  abstract setEdges(edges: ListUpdate<Edge>): void;
  /**
   * Adds edges at the end, as one transaction.
   *
   * @param edges - one edge or several
   */
  abstract addEdges(edges: Edge | readonly Edge[]): void;
  /**
   * Changes fields of an edge, as one transaction.
   *
   * @param id - the edge
   * @param update - the fields, or a function of the edge
   * @param options - whether to replace the edge
   */
  abstract updateEdge(id: string, update: ElementUpdate<Edge>, options?: UpdateOptions): void;
  /**
   * Changes fields of the data of an edge, as one transaction.
   *
   * @param id - the edge
   * @param update - the fields, or a function of the edge
   * @param options - whether to replace the data
   */
  abstract updateEdgeData(
    id: string,
    update: ElementUpdate<Edge, Partial<NonNullable<Edge['data']>>>,
    options?: UpdateOptions,
  ): void;

  /**
   * Applies changes. For `FlowTransactions` only: everything else writes a transaction.
   *
   * Called with an empty list when a live transaction that wrote here has been committed: a write-back
   * that waited for the frame is due now. `isLive` is already `false` for its elements.
   *
   * @param changes - what the interceptors and the application left
   * @param order - the ids in their new order, when the list is reordered
   */
  abstract apply(changes: readonly EdgeChange[], order?: readonly string[]): void;
  /**
   * Starts a draft, for `transact`. For `FlowTransactions` only. Until it ends, `apply` is for readers
   * inside the function: nothing is written back to an array or a directive.
   *
   * @returns ends the draft and puts back what was there before, the very same objects in the same order
   */
  abstract draft(): Unregister;
  /**
   * The ids of the edges whose end points changed, that came or went since the last call. For the
   * `SpatialService` and for an edge layer that draws, as `NodesState.takeChangedIds()`.
   *
   * @param nodeIds - the nodes that have changed, from `NodesState.takeChangedIds()`. Without them every
   *   node that has an edge is looked at. A caller passes them always or never.
   * @param reader - who asks. A layer passes the nodes
   */
  abstract takeChangedIds(nodeIds?: readonly string[], reader?: 'spatial' | 'layer'): readonly string[];
  /**
   * The ids of the edges that may have to be drawn differently since the last call. For the `FlowWriter` only.
   * While a draft of `transact()` is there it returns nothing.
   *
   * @param nodes - what `NodesState.takeWrites()` has said
   */
  abstract takeWrites(nodes: ReadonlyMap<string, number>): Iterable<string>;
  /**
   * Fills the state from an array and writes changes back to it.
   *
   * Several arrays may be connected. The one whose `sync()` last found an array, bound or initial,
   * fills the state; one that has none leaves it alone. `<wl-flow-provider>` connects its
   * `initialEdges` this way.
   *
   * @param source - the array and how to write it
   */
  abstract connectArray(source: ArraySource<Edge>): ArrayBinding;
  /**
   * Adds one edge that is defined elsewhere, by a directive in a template. A second source for an
   * id is reported and ignored.
   *
   * @param source - the edge and how to write it
   */
  abstract attach(source: EntitySource<Edge>): Unregister;
}
