import { DestroyRef, inject } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { FlowEvents } from '../contracts';
import type { FlowEventHandler, FlowSelection } from '../types';
import { injectInFlow } from '../utils/inject-in-flow';

/**
 * Hears when the selected nodes or edges change. It ends with the caller.
 *
 * @param handler - receives everything that is selected now
 */
export function injectOnSelectionChange<NodeType extends Node = Node, EdgeType extends Edge = Edge>(
  handler: FlowEventHandler<FlowSelection<NodeType, EdgeType>>,
): void {
  const end = injectInFlow(FlowEvents).on('selectionChange', handler as unknown as FlowEventHandler<FlowSelection>);
  inject(DestroyRef).onDestroy(end);
}
