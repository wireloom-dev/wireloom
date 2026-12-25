import { ConnectionMode, type ConnectHandle, type IsValidConnection } from '@wireloom/kernel';
import type { FlowOptions, HandleRegistry, NodesState } from '@wireloom/primitives';

/**
 * What decides whether an edge may end at a node.
 *
 * @internal
 */
export interface HandleSources {
  /** The nodes. */
  readonly nodes: NodesState;
  /** The handles on the screen. */
  readonly handles: HandleRegistry;
  /** The options, for what holds for every node. */
  readonly options: FlowOptions;
}

/**
 * A handle an edge may be attached to, with the check the application has put on it.
 *
 * @internal
 */
export interface UsableHandle extends ConnectHandle {
  /** The check of the handle. */
  readonly isValidConnection?: IsValidConnection | undefined;
}

/** What is known of a handle, on the screen or from its last measurement. */
interface KnownHandle {
  readonly type?: string | undefined;
  readonly id?: string | null | undefined;
  readonly usable: () => boolean;
  readonly isValidConnection?: () => IsValidConnection | undefined;
}

/**
 * The handle an end of a new edge is attached to, by the rules for a person who drags a connection.
 *
 * @internal
 * @param end - the node, the handle the agent has named, and whether the edge starts or ends there
 * @param sources - the flow
 * @returns the handle, or the reason why there is none, written for a model. Without a name it is the first one
 *   that fits. While a node is not on the screen and was not measured, nothing is known of its handles, and
 *   the named one is believed
 */
export function handleOf(
  end: { readonly nodeId: string; readonly handleId: string | null; readonly type: 'source' | 'target' },
  { nodes, handles, options }: HandleSources,
): UsableHandle | string {
  const { nodeId, handleId, type } = end;
  const node = nodes.node(nodeId);
  if (!node) return `There is no node "${nodeId}".`;
  if (!(node.connectable ?? options.get('nodesConnectable')())) return `The node "${nodeId}" cannot be connected.`;

  const onScreen: KnownHandle[] = handles.handlesOf(nodeId).map((handle) => ({
    type: handle.type,
    id: handle.id,
    usable: () => handle.connectable() && (type === 'source' ? handle.connectableStart() : handle.connectableEnd()),
    isValidConnection: handle.isValidConnection,
  }));
  const bounds = nodes.handles(nodeId);
  if (onScreen.length === 0 && !bounds) return end;
  const known = onScreen.length > 0 ? onScreen : measured(bounds);

  // As a gesture in loose mode, an edge may also start at a target handle and end at a source handle.
  const isLoose = options.get('connectionMode')() === ConnectionMode.Loose;
  const fitting = known
    .filter((handle) => isLoose || handle.type === type)
    .sort((a, b) => Number(b.type === type) - Number(a.type === type));
  const found =
    fitting.find((handle) => (handle.id ?? null) === handleId) ?? (handleId === null ? fitting[0] : undefined);
  if (!found) {
    const names = fitting.map(({ id }) => (id ? `"${id}"` : 'one without an id'));
    const others = names.length > 0 ? ` It has ${names.join(', ')}.` : '';
    return `The node "${nodeId}" has no ${type} handle${handleId === null ? '' : ` "${handleId}"`}.${others}`;
  }
  if (!found.usable()) return `The ${type} handle of the node "${nodeId}" cannot be connected.`;
  return {
    nodeId,
    handleId: found.id ?? null,
    type: found.type === 'target' ? 'target' : 'source',
    isValidConnection: found.isValidConnection?.(),
  };
}

function measured(bounds: ReturnType<NodesState['handles']>): KnownHandle[] {
  const usable = (): boolean => true;
  return [...(bounds?.source ?? []), ...(bounds?.target ?? [])].map(({ id, type }) => ({ id, type, usable }));
}
