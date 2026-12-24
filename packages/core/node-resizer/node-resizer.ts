import {
  Component,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  input,
  numberAttribute,
  output,
} from '@angular/core';
import {
  ResizeControlVariant,
  defaults,
  type ControlPosition,
  type ResizeParamsWithDirection,
  type StyleDeclarations,
} from '@wireloom/kernel';
import type { ResizeControlDirection, ResizeEvent, ShouldResize } from '@wireloom/primitives';
import { NodeResizeControl } from './node-resize-control';
import { toCssDeclarations } from './css-declarations';

/*
 * Ported from packages/react/src/additional-components/NodeResizer/NodeResizer.tsx of xyflow at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */

/** As upstream, the handles come after the lines and so lie above them. */
const lines: readonly ControlPosition[] = ['top', 'right', 'bottom', 'left'];
const handles: readonly ControlPosition[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const controls: readonly Readonly<{ position: ControlPosition; variant: ResizeControlVariant }>[] = [
  ...lines.map((position) => ({ position, variant: ResizeControlVariant.Line })),
  ...handles.map((position) => ({ position, variant: ResizeControlVariant.Handle })),
];

/**
 * Lines and handles around a node that resize it.
 *
 * @example
 * ```html
 * <wl-node-resizer minWidth="100" [isVisible]="selected()" />
 * ```
 */
@Component({
  selector: 'wl-node-resizer',
  imports: [NodeResizeControl],
  template: `@if (isVisible()) {
    @for (control of controls; track control.position) {
      <wl-node-resize-control
        [class]="control.variant === 'line' ? lineClass() : handleClass()"
        [style]="control.variant === 'line' ? lineDeclarations() : handleDeclarations()"
        [style.border-color]="control.variant === 'line' ? color() : undefined"
        [style.background-color]="control.variant === 'line' ? undefined : color()"
        [nodeId]="nodeId()"
        [position]="control.position"
        [variant]="control.variant"
        [minWidth]="minWidth()"
        [minHeight]="minHeight()"
        [maxWidth]="maxWidth()"
        [maxHeight]="maxHeight()"
        [keepAspectRatio]="keepAspectRatio()"
        [resizeDirection]="resizeDirection()"
        [autoScale]="autoScale()"
        [shouldResize]="shouldResize()"
        (resizeStart)="resizeStart.emit($event)"
        (resize)="resize.emit($event)"
        (resizeEnd)="resizeEnd.emit($event)"
      />
    }
  }`,
  encapsulation: ViewEncapsulation.None,
  // The colours are bound here and not passed on, because as upstream they win over the styles.
  host: { style: 'display: contents' },
})
export class NodeResizer {
  /** The node. The node around the resizer by default. */
  readonly nodeId = input<string>();

  /** The colour of the lines and handles. */
  readonly color = input<string>();

  /** A class for the handles. */
  readonly handleClass = input<string>();

  /** Styles of the handles. */
  readonly handleStyle = input<StyleDeclarations>();

  /** A class for the lines. */
  readonly lineClass = input<string>();

  /** Styles of the lines. */
  readonly lineStyle = input<StyleDeclarations>();

  /**
   * Whether the controls are there.
   *
   * @default true
   */
  readonly isVisible = input(true, { transform: booleanAttribute });

  /**
   * The smallest width.
   *
   * @default 10
   */
  readonly minWidth = input(defaults.resizeMinSize, { transform: numberAttribute });

  /**
   * The smallest height.
   *
   * @default 10
   */
  readonly minHeight = input(defaults.resizeMinSize, { transform: numberAttribute });

  /**
   * The largest width.
   *
   * @default no limit
   */
  readonly maxWidth = input(defaults.resizeMaxSize, { transform: numberAttribute });

  /**
   * The largest height.
   *
   * @default no limit
   */
  readonly maxHeight = input(defaults.resizeMaxSize, { transform: numberAttribute });

  /**
   * Whether width and height keep their ratio.
   *
   * @default false
   */
  readonly keepAspectRatio = input(false, { transform: booleanAttribute });

  /**
   * Whether the handles keep their size on the screen when the viewport is zoomed out.
   *
   * @default true
   */
  readonly autoScale = input(true, { transform: booleanAttribute });

  /** The direction the node may be resized in. Both by default. */
  readonly resizeDirection = input<ResizeControlDirection>();

  /** Asked for every step; `false` skips it. */
  readonly shouldResize = input<ShouldResize>();

  /** The user starts to resize. */
  readonly resizeStart = output<ResizeEvent>();

  /** The node was resized by one step. */
  // eslint-disable-next-line @angular-eslint/no-output-native -- upstream's name; the native event fires on the window only
  readonly resize = output<ResizeEvent<ResizeParamsWithDirection>>();

  /** The user has resized the node. */
  readonly resizeEnd = output<ResizeEvent>();

  /** The eight controls. */
  protected readonly controls = controls;

  /** The styles of the handles, as Angular takes them. */
  protected readonly handleDeclarations = computed(() => toCssDeclarations(this.handleStyle()));

  /** The styles of the lines, as Angular takes them. */
  protected readonly lineDeclarations = computed(() => toCssDeclarations(this.lineStyle()));
}
