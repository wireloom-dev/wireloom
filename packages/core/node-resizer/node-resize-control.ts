import { Component, ViewEncapsulation, booleanAttribute, computed, input } from '@angular/core';
import { ResizeControlVariant, type ControlPosition } from '@wireloom/kernel';
import { WlResizeControl, injectViewport } from '@wireloom/primitives';

/*
 * The classes, the styles and the default positions are those of React Flow,
 * packages/react/src/additional-components/NodeResizer/NodeResizeControl.tsx at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */

/**
 * One control that resizes a node: a corner, a side, or an icon of your own as content.
 *
 * Without a `position` a handle is at the bottom right and a line at the right.
 *
 * @example
 * ```html
 * <wl-node-resize-control minWidth="100" style="background: transparent; border: none">
 *   <app-resize-icon />
 * </wl-node-resize-control>
 * ```
 */
@Component({
  selector: 'wl-node-resize-control',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'angular-flow__resize-control nodrag',
    '[class.top]': "controlPosition().includes('top')",
    '[class.right]': "controlPosition().includes('right')",
    '[class.bottom]': "controlPosition().includes('bottom')",
    '[class.left]': "controlPosition().includes('left')",
    '[class.line]': 'isLine()',
    '[class.handle]': '!isLine()',
    '[style.border-color]': 'isLine() ? color() : undefined',
    '[style.background-color]': 'isLine() ? undefined : color()',
    '[style.scale]': 'scale()',
  },
})
export class NodeResizeControl extends WlResizeControl {
  private readonly viewport = injectViewport();

  /**
   * Whether the control looks like a square or like a line.
   *
   * @default 'handle'
   */
  readonly variant = input<ResizeControlVariant>(ResizeControlVariant.Handle);

  /** The colour. */
  readonly color = input<string>();

  /**
   * Whether a square keeps its size on the screen when the viewport is zoomed out.
   *
   * @default true
   */
  readonly autoScale = input(true, { transform: booleanAttribute });

  /** Whether it is a line, for the classes and the colour. */
  protected readonly isLine = computed(() => this.variant() === ResizeControlVariant.Line);

  /** The right side for a line and the bottom right for a handle, as upstream. */
  protected override readonly defaultPosition = computed<ControlPosition>(() =>
    this.isLine() ? 'right' : 'bottom-right',
  );

  /** Reads the viewport only where it matters, and is the same for every zoom above 1. */
  protected readonly scale = computed(() =>
    !this.isLine() && this.autoScale() ? Math.max(1 / this.viewport().zoom, 1) : undefined,
  );
}
