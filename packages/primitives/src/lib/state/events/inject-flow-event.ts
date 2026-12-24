import { DestroyRef, inject } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { FlowEvents } from '../../contracts';
import type { FlowEventHandler, FlowEventMap, FlowEventName } from '../../types';
import { injectInFlow } from '../../utils/inject-in-flow';

/**
 * Hears a channel of the flow the caller is inside: every output, `transaction` and
 * `transactionFrame`. It ends with the caller.
 *
 * A payload is one object, or the one argument itself. The arguments of the callbacks of React Flow
 * are found in it as follows; `on` and the rest of the name are the name of the channel.
 *
 * | Channel | Arguments upstream | Payload |
 * |---|---|---|
 * | `nodeClick`, `nodeDoubleClick`, `nodeContextMenu`, `nodeMouse…` | `(event, node)` | `{ event, node }` |
 * | `nodeDragStart`, `nodeDrag`, `nodeDragStop` | `(event, node, nodes)` | `{ event, node, nodes }` |
 * | `selectionDragStart`, `selectionDrag`, `selectionDragStop`, `selectionContextMenu` | `(event, nodes)` | `{ event, nodes }` |
 * | `edgeClick`, `edgeDoubleClick`, `edgeContextMenu`, `edgeMouse…` | `(event, edge)` | `{ event, edge }` |
 * | `moveStart`, `move`, `moveEnd` | `(event, viewport)` | `{ event, viewport }` |
 * | `connectStart`, `clickConnectStart` | `(event, params)` | `{ event, nodeId, handleId, handleType }` |
 * | `connectEnd`, `clickConnectEnd` | `(event, connectionState)` | `{ event, connectionState }` |
 * | `reconnect` | `(oldEdge, newConnection)` | `{ oldEdge, newConnection }` |
 * | `reconnectStart` | `(event, edge, handleType)` | `{ event, edge, handleType }` |
 * | `reconnectEnd` | `(event, edge, handleType, connectionState)` | `{ event, edge, handleType, connectionState }` |
 * | `flowError` (`onError`) | `(code, message)` | `{ code, message }` |
 * | `nodeChanges` (`onNodesChange`), `edgeChanges` (`onEdgesChange`) | `(changes)` | a changeset with the changes |
 * | `selectionChange`, `delete` | `({ nodes, edges })` | the same |
 * | `nodesDelete`, `edgesDelete` | `(elements)` | the same array |
 * | `connect` | `(connection)` | the same |
 * | `init` | `(instance)` | the same |
 * | `pane…`, `selectionStart`, `selectionEnd` | `(event)` | the same event |
 * | `selectionClick`, `nodesInitialized`, `transaction`, `transactionFrame` | none | `{ event, nodes }`, nothing, the transaction |
 *
 * @param name - the channel
 * @param handler - receives the payload
 *
 * @example
 * ```ts
 * injectFlowEvent('nodeDragStop', ({ node }) => save(node));
 * ```
 */
export function injectFlowEvent<Name extends FlowEventName, NodeType extends Node = Node, EdgeType extends Edge = Edge>(
  name: Name,
  handler: FlowEventHandler<FlowEventMap<NodeType, EdgeType>[Name]>,
): void {
  const end = injectInFlow(FlowEvents).on(name, handler as FlowEventHandler<unknown>);
  inject(DestroyRef).onDestroy(end);
}
