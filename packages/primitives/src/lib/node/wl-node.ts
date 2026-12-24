import { Directive, inject, input, model, output } from '@angular/core';
import type { Node, XYPosition } from '@wireloom/kernel';
import { DirectiveSources } from '../contracts';
import { ENTITY_ORIGIN, NODE_CONTEXT, NODE_ID } from '../tokens';
import type { BooleanInput, NodeContext, NumberInput } from '../types';
import { toOptionalBoolean, toOptionalNumber } from '../utils/coerce';
import { createNodeContext } from './node-context';

/**
 * Makes an element or a component a node: it is placed, dragged, selected and measured by the flow.
 *
 * @example
 * ```html
 * <app-task-card wlNode [id]="task.id" [(position)]="task.position" [(selected)]="task.selected" />
 * ```
 */
@Directive({
  selector: '[wlNode]',
  exportAs: 'wlNode',
  host: { class: 'wl-node' },
  providers: [
    { provide: NODE_ID, useFactory: () => inject(WlNode).id },
    { provide: NODE_CONTEXT, useFactory: () => inject(WlNode).context },
  ],
})
export class WlNode {
  /** The id. It must be unique in the flow. */
  readonly id = input.required<string>();

  /** The position in flow coordinates, or relative to the parent. A drag writes it back. */
  readonly position = model<XYPosition>({ x: 0, y: 0 });

  /** Whether the node is selected. A click writes it back. */
  readonly selected = model(false);

  /** The type: a name for styles, for gestures and for a node type of the kit. */
  readonly type = input<Node['type']>();

  /** The data of the application. */
  readonly data = input<Node['data']>();

  /** The parent. The position is relative to it. */
  readonly parentId = input<Node['parentId']>();

  /** A fixed width in pixels. A resize writes it back with `[(width)]`. */
  readonly width = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** When a resize has given the node a width. */
  readonly widthChange = output<number>();

  /** A fixed height in pixels. A resize writes it back with `[(height)]`. */
  readonly height = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** When a resize has given the node a height. */
  readonly heightChange = output<number>();

  /** The width until the node is measured, for the server. */
  readonly initialWidth = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The height until the node is measured, for the server. */
  readonly initialHeight = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** Whether the node is hidden. */
  readonly hidden = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the node can be dragged. The option `nodesDraggable` by default. */
  readonly draggable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the node can be selected. The option `elementsSelectable` by default. */
  readonly selectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the handles can be connected. The option `nodesConnectable` by default. */
  readonly connectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the user can delete the node. `true` by default. */
  readonly deletable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the node can be focused. The option `nodesFocusable` by default. */
  readonly focusable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** A selector of the part the node can be dragged by. Prefer the directive `wlDragHandle`. */
  readonly dragHandle = input<Node['dragHandle']>();

  /** The area the node must stay in; `parent` for the area of its parent. */
  readonly extent = input<Node['extent']>();

  /** Whether the parent grows when the node is dragged to its edge. */
  readonly expandParent = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** The point of the node the position refers to. The option `nodeOrigin` by default. */
  readonly origin = input<Node['origin']>();

  /** The stacking order. */
  readonly zIndex = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The side of source handles that have no position of their own. */
  readonly sourcePosition = input<Node['sourcePosition']>();

  /** The side of target handles that have no position of their own. */
  readonly targetPosition = input<Node['targetPosition']>();

  /** The handles until the node is measured, for edges in the HTML of the server. */
  readonly handles = input<Node['handles']>();

  /** The label for assistive technology. */
  readonly ariaLabel = input<Node['ariaLabel']>();

  /** The role for assistive technology. */
  readonly ariaRole = input<Node['ariaRole']>();

  private ownContext: NodeContext | undefined;

  /** What the flow knows about the node, one signal per property. `injectNodeContext()` returns it inside the node. */
  get context(): NodeContext {
    return (this.ownContext ??= createNodeContext(this.id));
  }

  constructor() {
    if (inject(ENTITY_ORIGIN) === 'directive') inject(DirectiveSources).defineNode(this);
  }
}
