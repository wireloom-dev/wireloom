import { Component, ViewEncapsulation, booleanAttribute, input, numberAttribute } from '@angular/core';
import { defaults, type StyleDeclarations } from '@wireloom/kernel';

/**
 * What every edge is drawn with: the path, a wider invisible one that is easy to hit, and a label.
 *
 * @example
 * ```html
 * <svg:g wlBaseEdge [path]="path()" [labelX]="x()" [labelY]="y()" label="yes" />
 * ```
 */
@Component({
  selector: 'g[wlBaseEdge]',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class BaseEdge {
  /** The id of the path element. */
  readonly id = input<string>();

  /** The path, as the `d` attribute of an SVG path. */
  readonly path = input.required<string>();

  /** Styles of the path. */
  readonly pathStyle = input<StyleDeclarations>();

  /** The text of the label. */
  readonly label = input<string | number>();

  /** Styles of the text. */
  readonly labelStyle = input<StyleDeclarations>();

  /**
   * Whether the label has a background.
   *
   * @default true
   */
  readonly labelShowBg = input(true, { transform: booleanAttribute });

  /** Styles of the background. */
  readonly labelBgStyle = input<StyleDeclarations>();

  /**
   * The space around the text, horizontally and vertically.
   *
   * @default [2, 4]
   */
  readonly labelBgPadding = input<[number, number]>([2, 4]);

  /**
   * The radius of the corners of the background.
   *
   * @default 2
   */
  readonly labelBgBorderRadius = input(2, { transform: numberAttribute });

  /** The centre of the label. */
  readonly labelX = input<number>();

  /** The centre of the label. */
  readonly labelY = input<number>();

  /** The reference to the marker at the start: `url(#…)`. */
  readonly markerStart = input<string>();

  /** The reference to the marker at the end: `url(#…)`. */
  readonly markerEnd = input<string>();

  /**
   * The width of the area that reacts to a pointer.
   *
   * @default 20
   */
  readonly interactionWidth = input(defaults.edgeInteractionWidth, { transform: numberAttribute });
}
