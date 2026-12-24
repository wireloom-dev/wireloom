import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  FlowProvider,
  SpatialService,
  WlEdgeLayer,
  WlEdgeView,
  WlFlow,
  WlHandle,
  WlNode,
  WlNodeView,
  WlPane,
  WlViewport,
} from '@wireloom/core';
import { MiniMap } from '@wireloom/core/minimap';
import { frame } from '../graph';
import { gridEdges, gridNodes } from '../grid';
import { handles } from '../headless-graph';

/** The edges in view, each with its line. */
@Component({
  selector: 'svg[appLines]',
  imports: [WlEdgeView],
  hostDirectives: [WlEdgeLayer],
  template: `
    @for (id of ids(); track id) {
      <svg:g wlEdgeView [id]="id" #edge="wlEdgeView"><svg:path class="link" [attr.d]="edge.path()" /></svg:g>
    }
  `,
})
class Lines {
  protected readonly ids = inject(SpatialService).visibleEdgeIds;
}

/** The nodes in view. */
@Component({
  selector: 'app-boxes',
  imports: [WlHandle, WlNodeView],
  template: `
    @for (id of ids(); track id) {
      <section class="card" wlNodeView [id]="id">
        {{ id }}
        <i class="dot" wlHandle type="target" position="left"></i>
        <i class="dot" wlHandle type="source" position="right"></i>
      </section>
    }
  `,
})
class Boxes {
  protected readonly ids = inject(SpatialService).visibleNodeIds;
}

/** A headless flow that asks the library what is in view. Its nodes come from an array, or the template declares them. */
@Component({
  selector: 'app-culled-headless',
  imports: [Boxes, FlowProvider, Lines, MiniMap, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  template: `
    <div class="frame">
      <wl-flow-provider [initialNodes]="declared ? [] : nodes" [initialEdges]="edges">
        <div wlFlow onlyRenderVisibleElements [width]="frame.width" [height]="frame.height">
          <div wlPane></div>
          <div wlViewport>
            <svg appLines></svg>
            @if (declared) {
              @for (node of nodes; track node.id) {
                <section
                  class="card"
                  wlNode
                  [id]="node.id"
                  [position]="node.position"
                  [width]="node.width"
                  [height]="node.height"
                  [handles]="node.handles"
                >
                  {{ node.id }}
                  <i class="dot" wlHandle type="target" position="left"></i>
                  <i class="dot" wlHandle type="source" position="right"></i>
                </section>
              }
            } @else {
              <app-boxes />
            }
          </div>
          <wl-minimap />
        </div>
      </wl-flow-provider>
    </div>
  `,
})
export class CulledHeadless {
  protected readonly declared = inject(ActivatedRoute).snapshot.data['declared'] === true;
  protected readonly frame = frame;
  protected readonly nodes = gridNodes().map((node) => ({ ...node, width: 140, height: 50, handles }));
  protected readonly edges = gridEdges();
}
