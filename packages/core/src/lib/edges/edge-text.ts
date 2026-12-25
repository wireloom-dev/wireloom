import {
  Component,
  ViewEncapsulation,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { StyleDeclarations } from '@wireloom/kernel';
import { toDeclarations } from '@wireloom/primitives';
import { borderRadius, paddingOf, trueByDefault } from './edge-inputs';

/**
 * A text with a background, centred on a point. It is invisible until the browser has measured it.
 *
 * @example
 * ```html
 * <svg:g wlEdgeText [x]="labelX()" [y]="labelY()" [label]="label()" />
 * ```
 */
@Component({
  selector: 'g[wlEdgeText]',
  template: `
    @if (label()) {
      @if (labelShowBg()) {
        <svg:rect
          class="angular-flow__edge-textbg"
          [attr.width]="size().width + 2 * labelBgPadding()[0]"
          [attr.x]="-labelBgPadding()[0]"
          [attr.y]="-labelBgPadding()[1]"
          [attr.height]="size().height + 2 * labelBgPadding()[1]"
          [style]="background()"
          [attr.rx]="labelBgBorderRadius()"
          [attr.ry]="labelBgBorderRadius()"
        />
      }
      <!-- On one line, or the text has spaces around it that are measured. -->
      <!-- prettier-ignore -->
      <svg:text #text class="angular-flow__edge-text" dy="0.3em" [attr.y]="size().height / 2" [style]="textStyle()">{{ label() }}</svg:text>
    }
    <ng-content />
  `,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'angular-flow__edge-textwrapper',
    '[attr.transform]': 'transform()',
    '[attr.visibility]': "size().width ? 'visible' : 'hidden'",
  },
})
export class EdgeText {
  private readonly text = viewChild<ElementRef<SVGTextElement>>('text');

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

  /** The size of the text in flow coordinates, 0 until it is measured. */
  protected readonly size = signal({ width: 0, height: 0 }, { equal: sameSize });
  /** `labelStyle` as CSS declarations. */
  protected readonly textStyle = computed(() => toDeclarations(this.labelStyle()));
  /** `labelBgStyle` as CSS declarations. */
  protected readonly background = computed(() => toDeclarations(this.labelBgStyle()));
  /** Puts the middle of the measured text at `x` and `y`. */
  protected readonly transform = computed(() => {
    const { width, height } = this.size();
    return `translate(${String(this.x() - width / 2)} ${String(this.y() - height / 2)})`;
  });

  constructor() {
    afterRenderEffect({
      earlyRead: () => {
        this.label();
        this.labelStyle();
        // Test environments without layout do not have it.
        const box = (this.text()?.nativeElement as Partial<SVGTextElement> | undefined)?.getBBox?.();
        if (box) this.size.set({ width: box.width, height: box.height });
      },
    });
  }
}

interface Size {
  readonly width: number;
  readonly height: number;
}
function sameSize(a: Size, b: Size): boolean {
  return a.width === b.width && a.height === b.height;
}
