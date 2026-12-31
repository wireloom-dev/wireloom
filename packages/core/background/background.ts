import { Component, ViewEncapsulation, computed, inject, input, numberAttribute } from '@angular/core';
import { BackgroundVariant } from '@wireloom/kernel';
import { injectPartInputs, type PartInputs } from '@wireloom/core';
import { FLOW_ID, injectViewport } from '@wireloom/primitives';
import { linePath, patternGeometry, patternOrigin, patternTranslation, type Pair } from './pattern-geometry';

/** A number, or one for each axis. An attribute is a string. */
const gapOf = (value: number | string | [number, number] | undefined): number | [number, number] =>
  Array.isArray(value) ? value : numberAttribute(value, 20);
const offsetOf = (value: number | string | [number, number] | undefined): number | [number, number] =>
  Array.isArray(value) ? value : numberAttribute(value, 0);

/**
 * A pattern behind the nodes that moves with the viewport. Several can lie on top of each other; give each
 * an `id` of its own then.
 *
 * @example
 * ```html
 * <wire-loom [nodes]="nodes">
 *   <wl-background id="fine" variant="lines" gap="10" />
 *   <wl-background id="coarse" variant="lines" gap="100" color="#ccc" />
 * </wire-loom>
 * ```
 */
@Component({
  selector: 'wl-background',
  template: `
    <svg width="100%" height="100%" [style.display]="'block'">
      <pattern
        patternUnits="userSpaceOnUse"
        [attr.id]="patternId()"
        [attr.x]="origin()[0]"
        [attr.y]="origin()[1]"
        [attr.width]="geometry().cell[0]"
        [attr.height]="geometry().cell[1]"
        [attr.patternTransform]="translation()"
      >
        @if (dots()) {
          <svg:circle
            [attr.cx]="geometry().mark / 2"
            [attr.cy]="geometry().mark / 2"
            [attr.r]="geometry().mark / 2"
            [class]="patternClasses()"
          />
        } @else {
          <svg:path [attr.stroke-width]="given.lineWidth()" [attr.d]="path()" [class]="patternClasses()" />
        }
      </pattern>
      <rect x="0" y="0" width="100%" height="100%" [attr.fill]="'url(#' + patternId() + ')'" />
    </svg>
  `,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'angular-flow__background angular-flow__container',
    'data-testid': 'wl__background',
    '[style.--global--xy-background-color-props]': 'given.bgColor()',
    '[style.--global--xy-background-pattern-color-props]': 'given.color()',
    '[style.display]': "given.hidden?.() ? 'none' : null",
  },
})
export class Background {
  private readonly flowId = inject(FLOW_ID);
  private readonly viewport = injectViewport();

  /** Tells several backgrounds of a flow apart. */
  readonly id = input<string>();

  /**
   * The pattern.
   *
   * @default 'dots'
   */
  readonly variant = input<BackgroundVariant, BackgroundVariant | undefined>(BackgroundVariant.Dots, {
    transform: (value) => value ?? BackgroundVariant.Dots,
  });

  /**
   * The distance between the marks, for both axes or for each.
   *
   * @default 20
   */
  readonly gap = input<number | [number, number], number | string | [number, number] | undefined>(20, {
    transform: gapOf,
  });

  /** The size of a dot or a cross: 1 for dots and 6 for crosses by default. Lines have none. */
  readonly size = input<number | undefined, unknown>(undefined, { transform: numberAttribute });

  /**
   * How far the pattern is moved, for both axes or for each.
   *
   * @default 0
   */
  readonly offset = input<number | [number, number], number | string | [number, number] | undefined>(0, {
    transform: offsetOf,
  });

  /**
   * The width of the lines.
   *
   * @default 1
   */
  readonly lineWidth = input<number, unknown>(1, { transform: (value) => numberAttribute(value, 1) });

  /** The colour of the pattern. */
  readonly color = input<string>();

  /** The colour behind the pattern. */
  readonly bgColor = input<string>();

  /** A class for the pattern. */
  readonly patternClass = input<string>();

  /** What it shows: the inputs, unless an agent has changed them. */
  protected readonly given: PartInputs<Background> = injectPartInputs('background', this);
  /** The id the rectangle paints with: unique for each flow and each `id`. */
  protected readonly patternId = computed(() => `pattern-${this.flowId()}${this.id() ?? ''}`);
  /** A circle for dots, a path for the other patterns. */
  protected readonly dots = computed(() => this.given.variant() === BackgroundVariant.Dots);
  /** The classes of upstream for the shape, and `patternClass`. */
  protected readonly patternClasses = computed(() =>
    ['angular-flow__background-pattern', this.given.variant(), this.given.patternClass()].filter(Boolean).join(' '),
  );

  // The zoom alone, so that panning computes nothing but the place of the pattern.
  private readonly zoom = computed(() => this.viewport().zoom);
  /** The sizes of the pattern at the zoom of the flow. */
  protected readonly geometry = computed(() =>
    patternGeometry({
      variant: this.given.variant(),
      gap: this.given.gap(),
      size: this.given.size(),
      offset: this.given.offset(),
      zoom: this.zoom(),
    }),
  );
  /** Where the pattern starts: what panning changes. */
  protected readonly origin = computed<Pair>(() => patternOrigin(this.viewport(), this.geometry().cell));
  /** The `patternTransform` that centres a mark in its cell. */
  protected readonly translation = computed(() => patternTranslation(this.geometry().shift));
  /** The path of lines and crosses. */
  protected readonly path = computed(() => linePath(this.geometry().dimensions));
}
