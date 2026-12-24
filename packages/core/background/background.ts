import { Component, ViewEncapsulation, input, numberAttribute } from '@angular/core';
import { BackgroundVariant } from '@wireloom/kernel';

/**
 * A pattern behind the nodes that moves with the viewport. Several can lie on top of each other.
 *
 * @example
 * ```html
 * <wire-loom [nodes]="nodes"><wl-background variant="dots" gap="16" /></wire-loom>
 * ```
 */
@Component({
  selector: 'wl-background',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__background angular-flow__container', 'data-testid': 'wl__background' },
})
export class Background {
  /** Tells several backgrounds of a flow apart. */
  readonly id = input<string>();

  /**
   * The pattern.
   *
   * @default 'dots'
   */
  readonly variant = input<BackgroundVariant>(BackgroundVariant.Dots);

  /**
   * The distance between the marks, for both axes or for each.
   *
   * @default 20
   */
  readonly gap = input<number | [number, number]>(20);

  /** The size of a dot or a cross: 1 for dots and 6 for crosses by default. */
  readonly size = input<number>();

  /**
   * How far the pattern is moved, for both axes or for each.
   *
   * @default 0
   */
  readonly offset = input<number | [number, number]>(0);

  /**
   * The width of the lines.
   *
   * @default 1
   */
  readonly lineWidth = input(1, { transform: numberAttribute });

  /** The colour of the pattern. */
  readonly color = input<string>();

  /** The colour behind the pattern. */
  readonly bgColor = input<string>();

  /** A class for the pattern. */
  readonly patternClass = input<string>();
}
