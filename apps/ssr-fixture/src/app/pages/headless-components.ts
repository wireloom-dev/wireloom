import { Component, signal } from '@angular/core';
import { WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlPortalOutlet, WlViewport } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { EdgeToolbar } from '@wireloom/core/edge-toolbar';
import { MiniMap } from '@wireloom/core/minimap';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { NodeToolbar } from '@wireloom/core/node-toolbar';
import { frame } from '../graph';
import { links, tasks } from '../headless-graph';

/** The additional components in a flow written with the headless directives. */
@Component({
  selector: 'app-headless-components',
  imports: [
    Background,
    Controls,
    EdgeToolbar,
    MiniMap,
    NodeResizer,
    NodeToolbar,
    WlEdge,
    WlEdgeLayer,
    WlFlow,
    WlHandle,
    WlNode,
    WlPane,
    WlPortalOutlet,
    WlViewport,
  ],
  template: `
    <div class="frame">
      <div wlFlow class="angular-flow" [width]="frame.width" [height]="frame.height" fitView>
        <div wlPane></div>
        <div wlViewport>
          <svg wlEdgeLayer>
            @for (link of links(); track link.id) {
              <svg:g wlEdge [id]="link.id" [source]="link.from" [target]="link.to" #edge="wlEdge">
                <svg:path class="link" [attr.d]="edge.path()" />
              </svg:g>
            }
          </svg>
          <div wlPortalOutlet="edge-labels"></div>
          @for (task of tasks; track task.id) {
            <section
              class="card"
              wlNode
              [id]="task.id"
              [(position)]="task.position"
              [(selected)]="task.selected"
              [(width)]="task.width"
              [(height)]="task.height"
              [handles]="task.handles"
            >
              {{ task.id }}
              <i class="dot" wlHandle type="target" position="left"></i>
              <i class="dot" wlHandle type="source" position="right"></i>
              <wl-node-toolbar [isVisible]="true"
                ><button type="button">Tool of {{ task.id }}</button></wl-node-toolbar
              >
              @if (task.id === 'two') {
                <wl-node-resizer />
              }
            </section>
          }
        </div>
        <div wlPortalOutlet="root"></div>
        <wl-edge-toolbar edgeId="one-two" [isVisible]="true" x="210" y="85">
          <button type="button" (click)="presses.set(presses() + 1)">Tool of the edge: {{ presses() }}</button>
        </wl-edge-toolbar>
        <wl-background />
        <wl-controls />
        <wl-minimap pannable zoomable />
      </div>
    </div>
  `,
})
export class HeadlessComponents {
  protected readonly frame = frame;
  protected readonly tasks = tasks();
  protected readonly links = signal(links());
  protected readonly presses = signal(0);
}
