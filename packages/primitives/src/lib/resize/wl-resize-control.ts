import {
  DestroyRef,
  Directive,
  ElementRef,
  booleanAttribute,
  computed,
  inject,
  input,
  numberAttribute,
  output,
  signal,
  type Signal,
} from '@angular/core';
import { defaults, type ControlPosition, type ResizeParams, type ResizeParamsWithDirection } from '@wireloom/kernel';
import { ElementRegistry } from '../contracts';
import { NODE_ID } from '../tokens';
import type { FlowPart } from '../types';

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

const CONTROL = Symbol('resize control');

/** The part of a control. It leads the gesture to the control that was pressed, with its limits and its outputs. */
type ControlPart = FlowPart & { readonly [CONTROL]?: WlResizeControl };

/** The control behind a part, or `undefined` for any other part. */
export const controlOf = (part: FlowPart): WlResizeControl | undefined => (part as ControlPart)[CONTROL];

/**
 * Makes an element a control that resizes a node: the one around it, or the one named by `nodeId`. The look
 * and the place of the element are its own; a press on it never drags the node or moves the viewport.
 *
 * @example
 * ```html
 * <app-task-card wlNode id="a" [(position)]="position" [(width)]="width" [(height)]="height">
 *   <span wlResizeControl position="right" minWidth="120" class="grip"></span>
 * </app-task-card>
 * ```
 */
@Directive({ selector: '[wlResizeControl]', exportAs: 'wlResizeControl', host: { class: 'wl-resize-control' } })
export class WlResizeControl {
  private readonly around = inject(NODE_ID, { optional: true });

  /** The node. The node around the control by default. */
  readonly nodeId = input<string>();

  /**
   * The side or corner the control moves.
   *
   * @default 'bottom-right'
   */
  readonly position = input<ControlPosition>();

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

  /** The side or corner without a `position`. A component that extends the control may have another one. */
  protected readonly defaultPosition: Signal<ControlPosition> = signal('bottom-right');

  /** The side or corner the control moves, whether it was given or not. */
  readonly controlPosition: Signal<ControlPosition> = computed(() => this.position() ?? this.defaultPosition());

  constructor() {
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    const part = (): ControlPart => ({
      kind: 'resize-control',
      nodeId: this.nodeId() ?? this.around?.() ?? '',
      position: this.controlPosition(),
      [CONTROL]: this,
    });
    inject(DestroyRef).onDestroy(inject(ElementRegistry).register(element, part));
  }
}
