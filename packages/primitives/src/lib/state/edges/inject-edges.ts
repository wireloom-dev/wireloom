import { computed, inject, type Signal } from '@angular/core';
import type { Edge, HandleType, NodeConnection } from '@wireloom/kernel';
import { EdgesState } from '../../contracts';
import type { MaybeSignal } from '../../types';
import { readMaybeSignal } from '../../utils/coerce';
import { notImplemented } from '../../utils/not-implemented';

/** The part of an edge {@link injectEdgesData} returns. */
export type EdgeDataView<EdgeType extends Edge = Edge> = EdgeType extends unknown
  ? Pick<EdgeType, 'id' | 'type' | 'source' | 'target' | 'data'>
  : never;

/** Options of {@link injectNodeConnections}. */
export interface NodeConnectionsOptions {
  /** The node. The node the caller is inside by default. */
  readonly id?: MaybeSignal<string>;
  /** Only the handles of this type. */
  readonly handleType?: MaybeSignal<HandleType | undefined>;
  /** Only the handle with this id. It needs a `handleType`. */
  readonly handleId?: MaybeSignal<string | null | undefined>;
  /** Hears connections that were added. */
  readonly onConnect?: (connections: NodeConnection[]) => void;
  /** Hears connections that were removed. */
  readonly onDisconnect?: (connections: NodeConnection[]) => void;
}

/** All edges. */
export function injectEdges<EdgeType extends Edge = Edge>(): Signal<EdgeType[]> {
  const edges = inject(EdgesState);
  return computed(() => edges.list() as EdgeType[]);
}

/**
 * One edge.
 *
 * @param id - its id, or a signal of it
 */
export function injectEdge<EdgeType extends Edge = Edge>(id: MaybeSignal<string>): Signal<EdgeType | undefined> {
  const edges = inject(EdgesState);
  return computed(() => edges.edge(readMaybeSignal(id)) as EdgeType | undefined);
}

/**
 * The data of one edge. It does not change when the edge moves or is selected.
 *
 * @param id - its id, or a signal of it
 */
export function injectEdgesData<EdgeType extends Edge = Edge>(
  id: MaybeSignal<string>,
): Signal<EdgeDataView<EdgeType> | undefined>;
/**
 * The data of several edges. It does not change when an edge moves or is selected.
 *
 * @param ids - their ids, or a signal of them; an unknown id is left out
 */
export function injectEdgesData<EdgeType extends Edge = Edge>(
  ids: MaybeSignal<readonly string[]>,
): Signal<EdgeDataView<EdgeType>[]>;
/** Both forms. */
export function injectEdgesData(ids: MaybeSignal<string | readonly string[]>): Signal<unknown> {
  return notImplemented('WP-102', ids);
}

/**
 * The connections of a node or of one of its handles.
 *
 * @param options - the node, the handle, and who hears about changes
 */
export function injectNodeConnections(options: NodeConnectionsOptions = {}): Signal<NodeConnection[]> {
  return notImplemented('WP-102', options);
}
