import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import type { PanelPosition } from '@wireloom/kernel';

/** Content at a side or a corner of the flow. It does not move with the viewport. */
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
  protected readonly sides = computed(() => this.position().split('-').join(' '));
}
