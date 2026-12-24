import { Component, ViewEncapsulation, booleanAttribute, computed, input, output } from '@angular/core';
import type { FitViewOptions, PanelPosition } from '@wireloom/kernel';

/**
 * Buttons to zoom, to fit the view and to lock the flow. Content follows the buttons.
 *
 * @example
 * ```html
 * <wire-loom [nodes]="nodes"><wl-controls position="top-right" /></wire-loom>
 * ```
 */
@Component({
  selector: 'wl-controls',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'angular-flow__panel angular-flow__controls',
    'data-testid': 'wl__controls',
    '[class]': 'sides()',
    '[class.horizontal]': "orientation() === 'horizontal'",
    '[class.vertical]': "orientation() === 'vertical'",
  },
})
export class Controls {
  /**
   * Whether there are buttons to zoom.
   *
   * @default true
   */
  readonly showZoom = input(true, { transform: booleanAttribute });

  /**
   * Whether there is a button to fit the view.
   *
   * @default true
   */
  readonly showFitView = input(true, { transform: booleanAttribute });

  /**
   * Whether there is a button that turns dragging, connecting and selecting on and off.
   *
   * @default true
   */
  readonly showInteractive = input(true, { transform: booleanAttribute });

  /** Options of the button to fit the view. */
  readonly fitViewOptions = input<FitViewOptions>();

  /**
   * Where the controls are.
   *
   * @default 'bottom-left'
   */
  readonly position = input<PanelPosition>('bottom-left');

  /**
   * How the buttons are arranged.
   *
   * @default 'vertical'
   */
  readonly orientation = input<'horizontal' | 'vertical'>('vertical');

  /** The accessible name of the group. From the messages by default. */
  readonly ariaLabel = input<string>();

  /** The button to zoom in was pressed. */
  readonly zoomIn = output();

  /** The button to zoom out was pressed. */
  readonly zoomOut = output();

  /** The button to fit the view was pressed. */
  readonly fitView = output();

  /** The flow was locked or unlocked with the button. */
  readonly interactiveChange = output<boolean>();

  /** The class of each side the element touches. */
  protected readonly sides = computed(() => this.position().split('-').join(' '));
}
