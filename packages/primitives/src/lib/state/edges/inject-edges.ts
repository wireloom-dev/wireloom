import { computed, effect, inject, untracked, type Signal } from '@angular/core';
import {
  errorMessages,
  handleConnectionChange,
  type Edge,
  type HandleType,
  type NodeConnection,
} from '@wireloom/kernel';
import { EdgesState } from '../../contracts';
import { NODE_ID } from '../../tokens';
import type { MaybeSignal } from '../../types';
import { readMaybeSignal } from '../../utils/coerce';
import { injectInFlow } from '../../utils/inject-in-flow';
import { shallowEqual } from '../../utils/shallow-equal';
import { sameItems } from '../../utils/equality';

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
  /** Only the handle with this id. It needs a `handleType`; `null` and no id mean every handle of the type. */
  readonly handleId?: MaybeSignal<string | null | undefined>;
  /** Hears connections that were added. */
  readonly onConnect?: (connections: NodeConnection[]) => void;
  /** Hears connections that were removed. */
  readonly onDisconnect?: (connections: NodeConnection[]) => void;
}

/** All edges, as the application has them. */
export function injectEdges<EdgeType extends Edge = Edge>(): Signal<EdgeType[]> {
  const edges = injectInFlow(EdgesState);
  return computed(() => [...edges.list()] as EdgeType[]);
}

/**
 * One edge, with the default edge options filled in. It changes with that edge only.
 *
 * @param id - its id, or a signal of it
 */
export function injectEdge<EdgeType extends Edge = Edge>(id: MaybeSignal<string>): Signal<EdgeType | undefined> {
  const edges = injectInFlow(EdgesState);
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
  const edges = injectInFlow(EdgesState);
  const view = (id: string): EdgeDataView | undefined => {
    const edge = edges.edge(id);
    if (!edge) return undefined;
    const { source, target, type, data } = edge;
    return { id, ...(type !== undefined && { type }), source, target, ...(data && { data }) };
  };
  return computed(
    () => {
      const wanted = readMaybeSignal(ids);
      return typeof wanted === 'string' ? view(wanted) : wanted.flatMap((id) => view(id) ?? []);
    },
    {
      equal: (a: unknown, b: unknown) =>
        Array.isArray(a) && Array.isArray(b) ? sameItems<unknown>(a, b, shallowEqual) : shallowEqual(a, b),
    },
  );
}

/**
 * The connections of a node or of one of its handles.
 *
 * `onConnect` and `onDisconnect` hear what has changed since the last change detection; what is there at
 * the start is not reported.
 *
 * @param options - the node, the handle, and who hears about changes
 * @throws when there is neither an `id` nor a node around the caller, with the message of error 014
 *
 * @example
 * ```ts
 * readonly inputs = injectNodeConnections({ handleType: 'target' });
 * readonly full = computed(() => this.inputs().length >= 3);
 * ```
 */
export function injectNodeConnections(options: NodeConnectionsOptions = {}): Signal<NodeConnection[]> {
  const { handleType, handleId, onConnect, onDisconnect } = options;
  const edges = injectInFlow(EdgesState);
  const nodeId = options.id ?? inject(NODE_ID, { optional: true });
  if (nodeId === null) throw new Error(errorMessages.error014());

  const connections = computed(
    () => [
      ...edges.connections({
        nodeId: readMaybeSignal(nodeId),
        type: readMaybeSignal(handleType),
        handleId: readMaybeSignal(handleId),
      }),
    ],
    { equal: (a, b) => sameItems(a, b, shallowEqual) },
  );

  if (onConnect || onDisconnect) {
    let before: ReadonlyMap<string, NodeConnection> | undefined;
    effect(() => {
      const now = new Map(connections().map((connection) => [connection.edgeId, connection]));
      const previous = before ?? now;
      before = now;
      untracked(() => {
        handleConnectionChange(previous, now, onDisconnect);
        handleConnectionChange(now, previous, onConnect);
      });
    });
  }
  return connections;
}
