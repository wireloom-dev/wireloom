import { ConnectionMode, type ConnectHandle, type IsValidConnection } from '@wireloom/kernel';
import type { FlowRuntime } from '@wireloom/primitives';

/** A handle an edge may be attached to, with the check the application has put on it. */
export interface EdgeEnd extends ConnectHandle {
  readonly isValidConnection?: IsValidConnection | undefined;
}

/**
 * The handle an end of an edge is attached to, by the rules for a person who drags a connection and for the tool
 * `graph.addEdges`.
 *
 * @param type - whether the edge starts or ends there
 * @param nodeId - the node
 * @param handleId - the handle the agent has named. Without a name it is the first one that fits
 * @param runtime - the flow
 * @returns the handle, or `undefined` when there is none a person could connect. While nothing is known of the
 *   handles of a node, the named one is believed
 */
export function endOfEdge(
  type: 'source' | 'target',
  nodeId: string,
  handleId: string | null,
  { nodes, handles, options }: FlowRuntime,
): EdgeEnd | undefined {
  if (!(nodes.node(nodeId)?.connectable ?? options.get('nodesConnectable')())) return undefined;
  const onScreen = handles.handlesOf(nodeId);
  const bounds = nodes.handles(nodeId);
  if (onScreen.length === 0 && !bounds) return { nodeId, handleId, type };

  const known = [
    ...onScreen.map((handle) => ({
      type: handle.type,
      id: handle.id,
      isUsable: () => handle.connectable() && (type === 'source' ? handle.connectableStart() : handle.connectableEnd()),
      isValidConnection: handle.isValidConnection,
    })),
    ...(onScreen.length === 0 ? [...(bounds?.source ?? []), ...(bounds?.target ?? [])] : []).map((handle) => ({
      type: handle.type,
      id: handle.id ?? null,
      isUsable: () => true,
      isValidConnection: () => undefined,
    })),
  ];
  // In loose mode an edge may also start at a target handle and end at a source handle.
  const isLoose = options.get('connectionMode')() === ConnectionMode.Loose;
  const fitting = [
    ...known.filter((handle) => handle.type === type),
    ...known.filter((handle) => isLoose && handle.type !== type),
  ];
  const found = fitting.find(({ id }) => id === handleId) ?? (handleId === null ? fitting[0] : undefined);
  if (!found?.isUsable()) return undefined;
  return {
    nodeId,
    handleId: found.id,
    type: found.type === 'target' ? 'target' : 'source',
    isValidConnection: found.isValidConnection(),
  };
}
