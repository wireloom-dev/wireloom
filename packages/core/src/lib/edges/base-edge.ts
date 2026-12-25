import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import { defaults, type StyleDeclarations } from '@wireloom/kernel';
import { toDeclarations } from '@wireloom/primitives';
import { borderRadius, interactionWidthOf, paddingOf, trueByDefault } from './edge-inputs';
import { EdgeText } from './edge-text';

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
  imports: [EdgeText],
  template: `
    <svg:path
      class="angular-flow__edge-path"
      fill="none"
      [attr.id]="id()"
      [attr.d]="path()"
      [style]="style()"
      [attr.marker-start]="markerStart()"
      [attr.marker-end]="markerEnd()"
    />
    @if (interactionWidth(); as width) {
      <svg:path
        class="angular-flow__edge-interaction"
        fill="none"
        stroke-opacity="0"
        [attr.d]="path()"
        [attr.stroke-width]="width"
      />
    }
    @if (labelAt(); as at) {
      <svg:g
        wlEdgeText
        [x]="at.x"
        [y]="at.y"
        [label]="label()"
        [labelStyle]="labelStyle()"
        [labelShowBg]="labelShowBg()"
        [labelBgStyle]="labelBgStyle()"
        [labelBgPadding]="labelBgPadding()"
        [labelBgBorderRadius]="labelBgBorderRadius()"
      />
    }
  `,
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
  readonly interactionWidth = input(defaults.edgeInteractionWidth, { transform: interactionWidthOf });

  /** `pathStyle` as CSS declarations. */
  protected readonly style = computed(() => toDeclarations(this.pathStyle()));

  /** Where the label goes. There is none without a text and a place. */
  protected readonly labelAt = computed(() => {
    const [x, y] = [this.labelX(), this.labelY()];
    return this.label() && Number.isFinite(x) && Number.isFinite(y) ? { x: Number(x), y: Number(y) } : undefined;
  });
}
