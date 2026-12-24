import { Directive, input } from '@angular/core';
import {
  Position,
  defaults,
  type BezierPathOptions,
  type SmoothStepPathOptions,
  type StepPathOptions,
  type StyleDeclarations,
} from '@wireloom/kernel';
import { borderRadius, interactionWidthOf, paddingOf, trueByDefault } from './edge-inputs';

/** The inputs the built-in edges share. Extend it for an edge that takes the same ones. */
@Directive()
export abstract class BuiltInEdge {
  /** The id. */
  readonly id = input<string>();

  /** The start. */
  readonly sourceX = input.required<number>();

  /** The start. */
  readonly sourceY = input.required<number>();

  /** The end. */
  readonly targetX = input.required<number>();

  /** The end. */
  readonly targetY = input.required<number>();

  /**
   * The side of the node the edge leaves.
   *
   * @default 'bottom'
   */
  readonly sourcePosition = input<Position>(Position.Bottom);

  /**
   * The side of the node the edge arrives at.
   *
   * @default 'top'
   */
  readonly targetPosition = input<Position>(Position.Top);

  /** The handle the edge starts at. */
  readonly sourceHandleId = input<string | null>();

  /** The handle the edge ends at. */
  readonly targetHandleId = input<string | null>();

  /** Options of the path function. */
  readonly pathOptions = input<BezierPathOptions | SmoothStepPathOptions | StepPathOptions>();

  /** Styles of the path. */
  readonly style = input<StyleDeclarations>();

  /** The text of the label. */
  readonly label = input<string | number>();

  /** Styles of the text. */
  readonly labelStyle = input<StyleDeclarations>();

  /**
   * Whether the label has a background.
   *
   * @default true
   */
  readonly labelShowBg = input(true, { transform: trueByDefault });

  /** Styles of the background. */
  readonly labelBgStyle = input<StyleDeclarations>();

  /**
   * The space around the text, horizontally and vertically.
   *
   * @default [2, 4]
   */
  readonly labelBgPadding = input<[number, number], [number, number] | undefined>([2, 4], { transform: paddingOf });

  /**
   * The radius of the corners of the background.
   *
   * @default 2
   */
  readonly labelBgBorderRadius = input(2, { transform: borderRadius });

  /** The reference to the marker at the start: `url(#…)`. */
  readonly markerStart = input<string>();

  /** The reference to the marker at the end: `url(#…)`. */
  readonly markerEnd = input<string>();

  /**
   * The width of the area that reacts to a pointer.
   *
   * @default 20
   */
  readonly interactionWidth = input(defaults.edgeInteractionWidth, { transform: interactionWidthOf });
}
