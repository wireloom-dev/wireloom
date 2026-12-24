import { Directive, booleanAttribute, input, numberAttribute, output } from '@angular/core';
import { defaults, type ControlPosition, type ResizeParams, type ResizeParamsWithDirection } from '@wireloom/kernel';

/** The payload of the outputs of a resize. */
export interface ResizeEvent<Params extends ResizeParams = ResizeParams> {
  /** The native event. */
  readonly event: MouseEvent;
  /** The rectangle of the node, and for `(resize)` the direction. */
  readonly params: Params;
}

/** Whether a step of a resize may happen. */
export type ShouldResize = (event: MouseEvent, params: ResizeParamsWithDirection) => boolean;

/** The directions a control may resize in. */
export type ResizeControlDirection = 'horizontal' | 'vertical';

/** Makes an element a control that resizes a node: the one around it, or the one named by `nodeId`. */
@Directive({ selector: '[wlResizeControl]', exportAs: 'wlResizeControl', host: { class: 'wl-resize-control' } })
export class WlResizeControl {
  /** The node. The node around the control by default. */
  readonly nodeId = input<string>();

  /**
   * The side or corner the control moves.
   *
   * @default 'bottom-right'
   */
  readonly position = input<ControlPosition>('bottom-right');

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

  /** The direction the control resizes in. Both by default. */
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
