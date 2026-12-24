import { Component, ViewEncapsulation, booleanAttribute, input, numberAttribute, output } from '@angular/core';
import { defaults, type ResizeParamsWithDirection, type StyleDeclarations } from '@wireloom/kernel';
import type { ResizeControlDirection, ResizeEvent, ShouldResize } from '@wireloom/primitives';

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
  template: '',
  encapsulation: ViewEncapsulation.None,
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
}
