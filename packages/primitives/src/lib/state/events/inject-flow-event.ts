import { DestroyRef, inject } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { FlowEvents } from '../../contracts';
import type { FlowEventHandler, FlowEventMap, FlowEventName } from '../../types';

/**
 * Hears a channel of the flow the caller is inside: every output, `transaction` and
 * `transactionFrame`. It ends with the caller.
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
  const end = inject(FlowEvents).on(name, handler as FlowEventHandler<unknown>);
  inject(DestroyRef).onDestroy(end);
}
