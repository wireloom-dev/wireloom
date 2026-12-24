import { Component, ViewEncapsulation, input, numberAttribute } from '@angular/core';
import { Position, type Align } from '@wireloom/kernel';

/**
 * Content beside a node, or beside several, that keeps its size when the viewport is zoomed.
 *
 * @example
 * ```html
 * <wl-node-toolbar position="right"><button>Copy</button></wl-node-toolbar>
 * ```
 */
@Component({
  selector: 'wl-node-toolbar',
  template: '<ng-template><ng-content /></ng-template>',
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: contents' },
})
export class NodeToolbar {
  /** The node or the nodes. The node around the toolbar by default. */
  readonly nodeId = input<string | readonly string[]>();

  /** Whether the toolbar is there. By default it is while its node is the only one selected. */
  readonly isVisible = input<boolean>();

  /**
   * The side of the node.
   *
   * @default 'top'
   */
  readonly position = input<Position>(Position.Top);

  /**
   * The distance to the node in pixels.
   *
   * @default 10
   */
  readonly offset = input(10, { transform: numberAttribute });

  /**
   * Where on the side.
   *
   * @default 'center'
   */
  readonly align = input<Align>('center');
}
