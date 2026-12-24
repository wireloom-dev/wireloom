import { Component, ViewEncapsulation, output } from '@angular/core';
import type { Connection } from '@wireloom/kernel';
import { WlHandle } from '@wireloom/primitives';

/**
 * A handle: a place on a node where edges start or end.
 *
 * @example
 * ```html
 * <wl-handle type="source" position="right" />
 * ```
 */
@Component({
  selector: 'wl-handle',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [
    {
      directive: WlHandle,
      inputs: ['type', 'position', 'id', 'connectable', 'connectableStart', 'connectableEnd', 'isValidConnection'],
    },
  ],
  host: { class: 'angular-flow__handle' },
})
export class Handle {
  /** An edge was connected to this handle. */
  readonly connect = output<Connection>();

  /** An edge was removed from this handle. */
  readonly disconnect = output<Connection>();
}
