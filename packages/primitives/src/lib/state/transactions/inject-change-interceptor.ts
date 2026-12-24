import { DestroyRef, inject } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { FlowTransactions } from '../../contracts';
import type { ChangeInterceptor } from '../../types';
import { injectInFlow } from '../../utils/inject-in-flow';

/**
 * Sees and rewrites every change of the flow the caller is inside, before the application does. It
 * ends with the caller.
 *
 * @param interceptor - passes the changes on with `next`
 *
 * @example
 * ```ts
 * injectChangeInterceptor((changes, next) => next(clampToBoard(changes)));
 * ```
 */
export function injectChangeInterceptor<NodeType extends Node = Node, EdgeType extends Edge = Edge>(
  interceptor: ChangeInterceptor<NodeType, EdgeType>,
): void {
  const end = injectInFlow(FlowTransactions).intercept(interceptor as unknown as ChangeInterceptor);
  inject(DestroyRef).onDestroy(end);
}
