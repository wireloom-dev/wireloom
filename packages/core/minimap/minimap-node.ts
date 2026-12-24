import { Directive, TemplateRef, inject } from '@angular/core';
import type { InternalNode, Node } from '@wireloom/kernel';

/** What is known when a node of the minimap is drawn. A `nodeComponent` has these as inputs. */
export interface MiniMapNodeProps<NodeType extends Node = Node> {
  /** The id. */
  readonly id: string;
  /** The node. */
  readonly node: InternalNode<NodeType>;
  /** The place in flow coordinates. */
  readonly x: number;
  /** The place in flow coordinates. */
  readonly y: number;
  /** The width in flow units. */
  readonly width: number;
  /** The height in flow units. */
  readonly height: number;
  /** The colour, from `nodeColor`. */
  readonly color: string | undefined;
  /** The radius of the corners, from `nodeBorderRadius`. */
  readonly borderRadius: number;
  /** The class, from `nodeClass`. The built-in rectangle has it; a shape of your own puts it where it wants. */
  readonly nodeClass: string | undefined;
  /** The colour of the border, from `nodeStrokeColor`. */
  readonly strokeColor: string | undefined;
  /** The width of the border, from `nodeStrokeWidth`. */
  readonly strokeWidth: number | undefined;
  /** How edges are smoothed: `crispEdges`, in the HTML of the server and in every browser. */
  readonly shapeRendering: string;
  /** Whether the node is selected. */
  readonly selected: boolean;
}

/** The context of `<ng-template wlMiniMapNode let-node>`. */
export interface MiniMapNodeContext<NodeType extends Node = Node> extends MiniMapNodeProps<NodeType> {
  /** The node. Its `type`, `dragging`, `hidden` and every other field are here. */
  readonly $implicit: InternalNode<NodeType>;
}

/**
 * The look of the nodes of a minimap as a template. The outermost elements need the prefix `svg:`. It wins
 * over a `nodeComponent`.
 *
 * @example
 * ```html
 * <wl-minimap>
 *   <ng-template wlMiniMapNode let-node let-x="x" let-y="y">
 *     <svg:circle [attr.cx]="x" [attr.cy]="y" r="40" [class.on]="node.selected" />
 *   </ng-template>
 * </wl-minimap>
 * ```
 */
@Directive({ selector: 'ng-template[wlMiniMapNode]' })
export class MiniMapNodeTemplate {
  /** The template. */
  readonly template = inject<TemplateRef<MiniMapNodeContext>>(TemplateRef);

  /**
   * Tells the template checker what `let-` variables are.
   *
   * @param directive - the directive
   * @param context - the context of the template
   */
  static ngTemplateContextGuard(directive: MiniMapNodeTemplate, context: unknown): context is MiniMapNodeContext {
    return context !== undefined;
  }
}
