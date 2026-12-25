import { Component, ViewEncapsulation, computed } from '@angular/core';
import { injectNodeContext } from '@wireloom/primitives';
import { pathThrough } from './geometry';
import { freehandType, readStroke } from './stroke';

/** Draws a stroke node. It is rendered on the server as any node with a `width` and a `height`. */
@Component({
  selector: 'wl-freehand-node',
  template: `
    @if (stroke(); as stroke) {
      <svg
        [attr.viewBox]="stroke.box"
        preserveAspectRatio="none"
        width="100%"
        height="100%"
        style="display: block; overflow: visible"
      >
        <path
          class="wl-freehand-hit"
          [attr.d]="d()"
          fill="none"
          [attr.stroke]="selected() ? 'var(--xy-selection-background-color, rgba(0, 89, 220, 0.25))' : 'transparent'"
          [attr.stroke-width]="stroke.width + 10"
          stroke-linecap="round"
          stroke-linejoin="round"
          style="pointer-events: stroke"
        />
        <path
          class="wl-freehand-line"
          [attr.d]="d()"
          fill="none"
          [attr.stroke]="stroke.color"
          [attr.stroke-width]="stroke.width"
          stroke-linecap="round"
          stroke-linejoin="round"
          style="pointer-events: stroke"
        />
      </svg>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: block; width: 100%; height: 100%' },
})
export class FreehandNode {
  private readonly node = injectNodeContext();
  /** Whether the node is selected, which shows around the line. */
  protected readonly selected = this.node.selected;
  /** What can be drawn of the data, or `null`. */
  protected readonly stroke = computed(() => readStroke(this.node.data()));
  /** The line as the `d` of the paths. */
  protected readonly d = computed(() => pathThrough(this.stroke()?.line ?? []));
}

/**
 * The node type of the strokes, for a flow that shows them and has no `wlFreehand`, which brings it along. Spread it
 * into the types of the application.
 *
 * @example
 * ```html
 * <wire-loom [nodeTypes]="freehandNodeTypes" [(nodes)]="nodes" />
 * ```
 */
export const freehandNodeTypes = { [freehandType]: FreehandNode } as const;
