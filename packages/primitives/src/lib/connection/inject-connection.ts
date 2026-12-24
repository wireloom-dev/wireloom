import { computed, type Signal } from '@angular/core';
import type { ConnectionState as ConnectionValue, Node } from '@wireloom/kernel';
import { ConnectionState } from '../contracts';
import { shallowEqual } from '../utils/shallow-equal';
import { injectInFlow } from '../utils/inject-in-flow';

/** The connection the user is making. Its positions change with every move of the pointer. */
export function injectConnection<NodeType extends Node = Node>(): Signal<ConnectionValue<NodeType>>;
/**
 * A part of the connection the user is making. The signal changes only when that part does; a list
 * or an object counts as the same when its entries are.
 *
 * @param selector - takes the part out of the connection
 *
 * @example
 * ```ts
 * readonly connecting = injectConnection((connection) => connection.inProgress);
 * ```
 */
export function injectConnection<Selected, NodeType extends Node = Node>(
  selector: (connection: ConnectionValue<NodeType>) => Selected,
): Signal<Selected>;
/** Both forms. */
export function injectConnection(selector?: (connection: ConnectionValue<Node>) => unknown): Signal<unknown> {
  const connection = injectInFlow(ConnectionState).connection as Signal<ConnectionValue<Node>>;
  return selector ? computed(() => selector(connection()), { equal: shallowEqual }) : connection;
}
