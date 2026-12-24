import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import { WlPortal } from '@wireloom/primitives';
import type { Guide } from './align';

/** Half the length of the bar at each end of a gap, in screen pixels. */
const BAR = 4;

/** The guides, above the nodes. They move with the viewport, and are as thin at every zoom. */
@Component({
  selector: 'wl-helper-lines-view',
  imports: [WlPortal],
  template: `
    <ng-container *wlPortal="'viewport-front'">
      @if (path(); as path) {
        <svg
          class="wl-helper-lines"
          aria-hidden="true"
          width="1"
          height="1"
          style="position: absolute; top: 0; left: 0; overflow: visible; pointer-events: none"
        >
          <path
            fill="none"
            style="stroke: var(--wl-helper-lines-color, #e6006a); pointer-events: none"
            [attr.stroke-width]="1 / zoom()"
            [attr.d]="path"
          />
        </svg>
      }
    </ng-container>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
})
export class HelperLinesView {
  readonly guides = input.required<readonly Guide[]>();
  readonly zoom = input.required<number>();

  protected readonly path = computed(() => {
    const bar = BAR / this.zoom();
    const line = (x1: number, y1: number, x2: number, y2: number): string =>
      `M${String(x1)},${String(y1)}L${String(x2)},${String(y2)}`;
    return this.guides()
      .map(({ kind, axis, from, to }) => {
        const drawn = line(from.x, from.y, to.x, to.y);
        if (kind === 'line') return drawn;
        const [x, y] = axis === 'x' ? [0, bar] : [bar, 0];
        const ends = [from, to].map((end) => line(end.x - x, end.y - y, end.x + x, end.y + y));
        return [drawn, ...ends].join('');
      })
      .join('');
  });
}
