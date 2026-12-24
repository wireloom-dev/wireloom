import { Component, ViewEncapsulation, booleanAttribute, input } from '@angular/core';
import { ResizeControlVariant } from '@wireloom/kernel';
import { WlResizeControl } from '@wireloom/primitives';

/** One control that resizes a node: a corner, a side, or an icon of your own as content. */
@Component({
  selector: 'wl-node-resize-control',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [
    {
      directive: WlResizeControl,
      inputs: [
        'nodeId',
        'position',
        'minWidth',
        'minHeight',
        'maxWidth',
        'maxHeight',
        'keepAspectRatio',
        'resizeDirection',
        'shouldResize',
      ],
      // eslint-disable-next-line @angular-eslint/no-output-native -- upstream's name; the native event fires on the window only
      outputs: ['resizeStart', 'resize', 'resizeEnd'],
    },
  ],
  host: {
    class: 'angular-flow__resize-control',
    '[class.line]': "variant() === 'line'",
    '[class.handle]': "variant() === 'handle'",
  },
})
export class NodeResizeControl {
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
}
