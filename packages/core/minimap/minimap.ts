import {
  Component,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  input,
  numberAttribute,
  output,
  type Type,
} from '@angular/core';
import type { Node, PanelPosition, XYPosition } from '@wireloom/kernel';
import type { NodeEvent } from '@wireloom/primitives';

/** A value for every node of the minimap, or a function of the node. */
export type MiniMapNodeValue<NodeType extends Node = Node> = string | ((node: NodeType) => string);

/** The payload of `(minimapClick)`. */
export interface MiniMapClickEvent {
  /** The native event. */
  readonly event: MouseEvent;
  /** The place in flow coordinates. */
  readonly position: XYPosition;
}

/**
 * A small picture of the flow with the part that is visible.
 *
 * @example
 * ```html
 * <wire-loom [nodes]="nodes"><wl-minimap pannable zoomable /></wire-loom>
 * ```
 */
@Component({
  selector: 'wl-minimap',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'angular-flow__panel angular-flow__minimap',
    'data-testid': 'wl__minimap',
    '[class]': 'sides()',
  },
})
export class MiniMap<NodeType extends Node = Node> {
  /** The nodes, for the types of the other inputs and the outputs only. It is never read. */
  readonly nodesOf = input<readonly NodeType[]>();

  /** The colour of a node. */
  readonly nodeColor = input<MiniMapNodeValue<NodeType>>();

  /** The colour of the border of a node. */
  readonly nodeStrokeColor = input<MiniMapNodeValue<NodeType>>();

  /** A class for a node. */
  readonly nodeClass = input<MiniMapNodeValue<NodeType>>();

  /**
   * The radius of the corners of a node.
   *
   * @default 5
   */
  readonly nodeBorderRadius = input(5, { transform: numberAttribute });

  /** The width of the border of a node. */
  readonly nodeStrokeWidth = input<number>();

  /** A component that draws each node, as SVG. Its inputs are the fields of `MiniMapNodeProps`. */
  readonly nodeComponent = input<Type<unknown>>();

  /** The colour of the background. */
  readonly bgColor = input<string>();

  /** The colour of the part that is not visible. */
  readonly maskColor = input<string>();

  /** The colour of the border of the visible part. */
  readonly maskStrokeColor = input<string>();

  /** The width of the border of the visible part. */
  readonly maskStrokeWidth = input<number>();

  /**
   * The radius of the corners of the visible part.
   *
   * @default 0
   */
  readonly maskBorderRadius = input(0, { transform: numberAttribute });

  /**
   * Where the minimap is.
   *
   * @default 'bottom-right'
   */
  readonly position = input<PanelPosition>('bottom-right');

  /**
   * Whether dragging in the minimap pans the flow.
   *
   * @default false
   */
  readonly pannable = input(false, { transform: booleanAttribute });

  /**
   * Whether the wheel zooms the flow over the minimap.
   *
   * @default false
   */
  readonly zoomable = input(false, { transform: booleanAttribute });

  /**
   * Whether dragging moves the other way.
   *
   * @default false
   */
  readonly inversePan = input(false, { transform: booleanAttribute });

  /**
   * How much one step of the wheel zooms.
   *
   * @default 1
   */
  readonly zoomStep = input(1, { transform: numberAttribute });

  /**
   * The space around the nodes.
   *
   * @default 5
   */
  readonly offsetScale = input(5, { transform: numberAttribute });

  /**
   * The width in pixels.
   *
   * @default 200
   */
  readonly width = input(200, { transform: numberAttribute });

  /**
   * The height in pixels.
   *
   * @default 150
   */
  readonly height = input(150, { transform: numberAttribute });

  /** The accessible name. From the messages by default; `null` for none. */
  readonly ariaLabel = input<string | null>();

  /** The minimap was clicked, on a node or beside it. */
  readonly minimapClick = output<MiniMapClickEvent>();

  /** A node was clicked. */
  readonly nodeClick = output<NodeEvent<NodeType>>();

  /** A node was double-clicked. */
  readonly nodeDoubleClick = output<NodeEvent<NodeType>>();

  /** The pointer came over a node. */
  readonly nodeMouseEnter = output<NodeEvent<NodeType>>();

  /** The pointer moved over a node. */
  readonly nodeMouseMove = output<NodeEvent<NodeType>>();

  /** The pointer left a node. */
  readonly nodeMouseLeave = output<NodeEvent<NodeType>>();

  /** The class of each side the element touches. */
  protected readonly sides = computed(() => this.position().split('-').join(' '));
}
