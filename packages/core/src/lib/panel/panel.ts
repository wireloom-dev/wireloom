import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import type { PanelPosition } from '@wireloom/kernel';
import { registerPanel, sidesOf } from './panel-part';

/**
 * Content at a side or a corner of the flow. It does not move with the viewport, and the pointer and
 * the wheel over it do not pan, zoom or select.
 *
 * Classes, styles and attributes such as `aria-label` go on the element itself.
 *
 * @example
 * ```html
 * <wire-loom [nodes]="nodes">
 *   <wl-panel position="top-right"><button (click)="save()">Save</button></wl-panel>
 * </wire-loom>
 * ```
 */
@Component({
  selector: 'wl-panel',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__panel', '[class]': 'sides()' },
})
export class Panel {
  /**
   * Where the panel is.
   *
   * @default 'top-left'
   */
  readonly position = input<PanelPosition>('top-left');

  /** The class of each side the element touches. */
  protected readonly sides = computed(() => sidesOf(this.position()));

  constructor() {
    registerPanel();
  }
}
