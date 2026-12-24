import { DestroyRef, Directive, TemplateRef, inject, input, type OnChanges } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import type { NodeTemplateContext, OfType, Unregister } from '@wireloom/primitives';
import { NodeTypeRegistry } from '../types/type-registry';

/**
 * The look of a node type as a template, inside the flow.
 *
 * Angular runs a template whenever the component that declares it is refreshed, and a component that binds
 * `[(nodes)]` is refreshed by every change of a node. For flows with many nodes, declare the templates in a small
 * component of their own inside `<wire-loom>`, or register component classes with `[nodeTypes]`.
 *
 * @example
 * ```html
 * <ng-template wlNodeType="task" [wlNodeTypeOf]="nodes()" let-node let-selected="selected">
 *   <b [class.on]="selected">{{ node.data.title }}</b>
 * </ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[wlNodeType]' })
export class WlNodeType<NodeType extends Node = Node, Name extends string = string> implements OnChanges {
  private readonly registry = inject(NodeTypeRegistry);
  private remove: Unregister | undefined;

  /** The type. */
  readonly wlNodeType = input.required<Name>();

  /** The nodes, for the types of the template only. It is never read. */
  readonly wlNodeTypeOf = input<readonly NodeType[]>();

  /** The template. */
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.remove?.());
  }

  /** Registers the template before the nodes are rendered. */
  ngOnChanges(): void {
    this.remove?.();
    this.remove = this.registry.add(this.wlNodeType(), this.template);
  }

  /**
   * Tells the template checker what `let-` variables are.
   *
   * @param directive - the directive
   * @param context - the context of the template
   */
  static ngTemplateContextGuard<NodeType extends Node, Name extends string>(
    directive: WlNodeType<NodeType, Name>,
    context: unknown,
  ): context is NodeTemplateContext<OfType<NodeType, Name>> {
    return context !== undefined;
  }
}
