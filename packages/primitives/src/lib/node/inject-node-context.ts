import { inject, type Signal } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { NODE_CONTEXT, NODE_ID } from '../tokens';
import type { NodeContext } from '../types';

/**
 * The id of the node the caller is inside.
 *
 * @throws when there is no node around the caller
 */
export function injectNodeId(): Signal<string> {
  return inject(NODE_ID);
}

/**
 * The node the caller is inside, one signal per property.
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
  return inject(NODE_CONTEXT) as unknown as NodeContext<NodeType>;
}
