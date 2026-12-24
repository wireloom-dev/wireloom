import { Component, ViewEncapsulation, booleanAttribute, input, numberAttribute } from '@angular/core';
import type { StyleDeclarations } from '@wireloom/kernel';

/** A text with a background, centred on a point. */
@Component({
  selector: 'g[wlEdgeText]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__edge-textwrapper' },
})
export class EdgeText {
  /** The centre of the text. */
  readonly x = input.required<number>();

  /** The centre of the text. */
  readonly y = input.required<number>();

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
}
