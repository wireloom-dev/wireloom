import { inject, type ProviderToken, type Signal } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { NODE_CONTEXT, NODE_ID } from '../tokens';
import type { NodeContext } from '../types';

/** `null` is how a flow inside a node says that its own parts are not in that node. */
function injectInNode<T>(token: ProviderToken<T>, caller: string): T {
  const value = inject(token, { optional: true });
  if (value === null) throw new Error(`${caller}() needs a node around it: a custom node or an element with wlNode.`);
  return value;
}

/**
 * The id of the node the caller is inside.
 *
 * @throws when there is no node around the caller
 */
export function injectNodeId(): Signal<string> {
  return injectInNode(NODE_ID, 'injectNodeId');
}

/**
 * The node the caller is inside, one signal per property. Read the position here and not from an input: an
 * input that changes while a node is dragged also refreshes the list of all nodes.
 *
 * @throws when there is no node around the caller
 *
 * @example
 * ```ts
 * readonly node = injectNodeContext<TaskNode>();
 * readonly title = computed(() => this.node.data().title);
 * ```
 */
export function injectNodeContext<NodeType extends Node = Node>(): NodeContext<NodeType> {
  return injectInNode(NODE_CONTEXT, 'injectNodeContext') as unknown as NodeContext<NodeType>;
}
