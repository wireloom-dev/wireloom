import { Component, inject, signal } from '@angular/core';
import { Panel, ViewportPortal, Wireloom, provideFlowGesture, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Lasso, LassoGesture } from './lasso-gesture';

/**
 * A gesture added with `provideFlowGesture()`: while the lasso is on, a drag on the pane draws around nodes and
 * selects them. A demonstration of the seam, not a lasso plugin.
 */
@Component({
  selector: 'app-lasso',
  imports: [Background, Panel, ViewportPortal, Wireloom],
  providers: [Lasso, provideFlowGesture(LassoGesture)],
  template: `
    <wire-loom [(nodes)]="nodes" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-background />
      <wl-viewport-portal>
        @if (lasso.line().length > 0) {
          <svg class="lasso" aria-hidden="true"><polygon [attr.points]="lasso.points()" /></svg>
        }
      </wl-viewport-portal>
      <wl-panel position="top-left">
        <button type="button" [attr.aria-pressed]="lasso.on()" (click)="lasso.on.set(!lasso.on())">Lasso</button>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    .lasso {
      position: absolute;
      overflow: visible;
      pointer-events: none;
    }
    polygon {
      fill: rgb(0 89 220 / 0.08);
      stroke: #0059dc;
      stroke-dasharray: 4;
    }
  `,
})
export default class LassoExample {
  protected readonly lasso = inject(Lasso);
  protected readonly nodes = signal<Node[]>(
    [
      [0, 0],
      [220, 40],
      [440, 0],
      [100, 180],
      [340, 200],
    ].map(([x = 0, y = 0], index) => ({
      id: String(index + 1),
      data: { label: `Node ${String(index + 1)}` },
      position: { x, y },
    })),
  );
}
