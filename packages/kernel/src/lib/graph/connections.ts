/*
 * The index of connections per node and handle. Ported from xyflow
 * packages/system/src/utils/connections.ts and store.ts (`updateConnectionLookup`) at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import type { EdgeBase, HandleType, NodeConnection } from '../model/index.js';

/** The part of an edge that makes a connection. */
export type ConnectingEdge = Readonly<Pick<EdgeBase, 'id' | 'source' | 'target' | 'sourceHandle' | 'targetHandle'>>;

/**
 * The key of the connections of a node, of the handles of one type or of one handle. A handle id
 * counts only together with a handle type, because ids are unique per type.
 *
 * @param nodeId - the node
 * @param handleType - the type of the handles, every type by default
 * @param handleId - the id of the handle, every handle of the type by default
 */
export function getConnectionLookupKey(
  nodeId: string,
  handleType?: HandleType | null,
  handleId?: string | null,
): string {
  if (!handleType) return nodeId;
  return handleId ? `${nodeId}-${handleType}-${handleId}` : `${nodeId}-${handleType}`;
}

/** The places of one connection: under which keys of the index, and under which key of their maps. */
function placesOf({ source, target, sourceHandle = null, targetHandle = null }: ConnectingEdge) {
  const from = `${source}-${String(sourceHandle)}`;
  const to = `${target}-${String(targetHandle)}`;
  const keysOf = (nodeId: string, type: HandleType, handleId: string | null): Set<string> =>
    new Set([nodeId, getConnectionLookupKey(nodeId, type), getConnectionLookupKey(nodeId, type, handleId)]);
  return [
    { keys: keysOf(source, 'source', sourceHandle), connectionKey: `${to}--${from}` },
    { keys: keysOf(target, 'target', targetHandle), connectionKey: `${from}--${to}` },
  ];
}

/**
 * Adds and removes edges in a connection index, in place. Only the maps of the nodes and handles
 * involved are replaced, so a map read earlier is a snapshot to compare with. A reconnected edge is
 * removed as it was and added as it is.
 *
 * As upstream, edges between the same two handles share one entry: the last one added is in the index,
 * and removing any of them removes the entry.
 *
 * @param lookup - the index, keyed as {@link getConnectionLookupKey}
 * @param added - the edges to add
 * @param removed - the edges to remove, with the ends they had; they go before anything is added
 */
export function updateConnectionLookup(
  lookup: Map<string, ReadonlyMap<string, NodeConnection>>,
  added: Iterable<ConnectingEdge>,
  removed: Iterable<ConnectingEdge> = [],
): void {
  // The maps this call made. They are copied once and may then be written to.
  const own = new Map<string, Map<string, NodeConnection>>();
  const ownMap = (key: string): Map<string, NodeConnection> => {
    let connections = own.get(key);
    if (!connections) {
      connections = new Map(lookup.get(key));
      own.set(key, connections);
      lookup.set(key, connections);
    }
    return connections;
  };
  for (const edge of removed) {
    for (const { keys, connectionKey } of placesOf(edge)) {
      for (const key of keys) {
        if (!lookup.get(key)?.has(connectionKey)) continue;
        const connections = ownMap(key);
        connections.delete(connectionKey);
        if (connections.size === 0) {
          own.delete(key);
          lookup.delete(key);
        }
      }
    }
  }
  for (const edge of added) {
    const { id: edgeId, source, target, sourceHandle = null, targetHandle = null } = edge;
    const connection: NodeConnection = { edgeId, source, target, sourceHandle, targetHandle };
    for (const { keys, connectionKey } of placesOf(edge)) {
      for (const key of keys) ownMap(key).set(connectionKey, connection);
    }
  }
}

/** Whether two states of a key hold the same connection objects. Two missing states are equal. */
export function areConnectionMapsEqual(
  a?: ReadonlyMap<string, NodeConnection>,
  b?: ReadonlyMap<string, NodeConnection>,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.size !== b.size) return false;
  for (const [key, connection] of a) {
    if (b.get(key) !== connection) return false;
  }
  return true;
}

const isSameConnection = (a: NodeConnection, b: NodeConnection | undefined): boolean =>
  a === b ||
  (a.edgeId === b?.edgeId &&
    a.source === b.source &&
    a.target === b.target &&
    a.sourceHandle === b.sourceHandle &&
    a.targetHandle === b.targetHandle);

/**
 * Calls back with the connections of `a` that `b` lacks, compared by value, or not at all when there
 * are none. `(next, previous)` gives the connections that were made, `(previous, next)` those that
 * were removed.
 */
export function handleConnectionChange(
  a: ReadonlyMap<string, NodeConnection>,
  b: ReadonlyMap<string, NodeConnection>,
  callback?: (difference: NodeConnection[]) => void,
): void {
  if (!callback) return;
  const difference = [...a].filter(([key, connection]) => !isSameConnection(connection, b.get(key)));
  if (difference.length > 0) callback(difference.map(([, connection]) => connection));
}
