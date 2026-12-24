import { DestroyRef, Directive, TemplateRef, inject, input, type OnChanges } from '@angular/core';
import type { Edge } from '@wireloom/kernel';
import type { EdgeTemplateContext, OfType, Unregister } from '@wireloom/primitives';
import { EdgeTypeRegistry } from '../types/type-registry';

/**
 * The look of an edge type as a template, inside the flow.
 *
 * @example
 * ```html
 * <ng-template wlEdgeType="link" [wlEdgeTypeOf]="edges()" let-edge>
 *   <svg:path [attr.d]="pathOf(edge)" />
 * </ng-template>
 * ```
 *
 * The outermost elements need the prefix `svg:`.
 */
@Directive({ selector: 'ng-template[wlEdgeType]' })
export class WlEdgeType<EdgeType extends Edge = Edge, Name extends string = string> implements OnChanges {
  private readonly registry = inject(EdgeTypeRegistry);
  private remove: Unregister | undefined;

  /** The type. */
  readonly wlEdgeType = input.required<Name>();

  /** The edges, for the types of the template only. It is never read. */
  readonly wlEdgeTypeOf = input<readonly EdgeType[]>();

  /** The template. */
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.remove?.());
  }

  /** Registers the template before the edges are rendered. */
  ngOnChanges(): void {
    this.remove?.();
    this.remove = this.registry.add(this.wlEdgeType(), this.template);
  }

  /**
   * Tells the template checker what `let-` variables are.
   *
   * @param directive - the directive
   * @param context - the context of the template
   */
  static ngTemplateContextGuard<EdgeType extends Edge, Name extends string>(
    directive: WlEdgeType<EdgeType, Name>,
    context: unknown,
  ): context is EdgeTemplateContext<OfType<EdgeType, Name>> {
    return context !== undefined;
  }
}
