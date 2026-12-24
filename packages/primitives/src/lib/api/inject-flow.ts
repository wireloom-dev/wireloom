import type { Edge, Node } from '@wireloom/kernel';
import { FLOW_INSTANCE } from '../tokens';
import type { WireloomInstance } from '../types';
import { injectInFlow } from '../utils/inject-in-flow';

/**
 * The flow the caller is inside: read and change nodes, edges and the viewport.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * private readonly flow = injectFlow<TaskNode>();
 *
 * done(id: string): void {
 *   this.flow.updateNodeData(id, { done: true });
 * }
 * ```
 */
export function injectFlow<NodeType extends Node = Node, EdgeType extends Edge = Edge>(): WireloomInstance<
  NodeType,
  EdgeType
> {
  return injectInFlow(FLOW_INSTANCE) as unknown as WireloomInstance<NodeType, EdgeType>;
}
