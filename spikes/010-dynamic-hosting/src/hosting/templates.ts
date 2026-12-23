import { Directive, inject, input, TemplateRef } from '@angular/core';
import type { Edge, EdgeProps, Node, NodeProps } from './model';

/** The members of the node union whose `type` is `Name`; all of them when `type` is not narrowed. */
export type OfType<N extends { type: string }, Name extends string> = [
  Extract<N, { type: Name }>,
] extends [never]
  ? N
  : Extract<N, { type: Name }>;

/** Context of a node template. `let-node` is the props object; each prop is also a `let-` name. */
export type NodeTemplateContext<N extends Node = Node> = NodeProps<N> & { $implicit: NodeProps<N> };
export type EdgeTemplateContext<E extends Edge = Edge> = EdgeProps<E> & { $implicit: EdgeProps<E> };

@Directive({ selector: 'ng-template[wlNodeType]' })
export class WlNodeType<N extends Node = Node, Name extends string = string> {
  readonly wlNodeType = input.required<Name>();
  /** Never read at run time: it gives the template checker the node type. */
  readonly wlNodeTypeOf = input<readonly N[]>();
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);

  static ngTemplateContextGuard<N extends Node, Name extends string>(
    _directive: WlNodeType<N, Name>,
    context: unknown,
  ): context is NodeTemplateContext<OfType<N, Name>> {
    return context !== undefined;
  }
}

@Directive({ selector: 'ng-template[wlEdgeType]' })
export class WlEdgeType<E extends Edge = Edge, Name extends string = string> {
  readonly wlEdgeType = input.required<Name>();
  /** Never read at run time: it gives the template checker the edge type. */
  readonly wlEdgeTypeOf = input<readonly E[]>();
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);

  static ngTemplateContextGuard<E extends Edge, Name extends string>(
    _directive: WlEdgeType<E, Name>,
    context: unknown,
  ): context is EdgeTemplateContext<OfType<E, Name>> {
    return context !== undefined;
  }
}

/** `$implicit` is the values object itself, so the context needs no second object per node. */
export function asTemplateContext<T extends object>(values: T): T & { $implicit: T } {
  return Object.defineProperty(values, '$implicit', { value: values }) as T & { $implicit: T };
}
