import { Component, signal } from '@angular/core';
import { WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport } from '@wireloom/core';

/** A headless flow that says no size at all: only a browser can show it. */
@Component({
  selector: 'app-headless-measured',
  imports: [WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  template: `
    <div class="frame">
      <div wlFlow fitView>
        <div wlPane></div>
        <div wlViewport>
          <svg wlEdgeLayer>
            <svg:g wlEdge id="a-b" source="a" target="b" #edge="wlEdge">
              <svg:path class="link" [attr.d]="edge.path()" />
            </svg:g>
          </svg>
          <section class="card" wlNode id="a" [(position)]="a">
            Short
            <i class="dot" wlHandle type="source" position="right"></i>
          </section>
          <section class="card" wlNode id="b" [(position)]="b">
            A text<br />of two lines
            <i class="dot" wlHandle type="target" position="left"></i>
          </section>
        </div>
      </div>
    </div>
  `,
})
export class HeadlessMeasured {
  protected readonly a = signal({ x: 0, y: 0 });
  protected readonly b = signal({ x: 240, y: 120 });
}
