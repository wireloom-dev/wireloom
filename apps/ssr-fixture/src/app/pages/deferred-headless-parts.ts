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
import { Press } from './deferred-parts';

/** What `deferred-parts` shows, in a flow written with the headless directives. */
@Component({
  selector: 'app-deferred-headless-parts',
  imports: [
    Background,
    Controls,
    EdgeToolbar,
    MiniMap,
    NodeResizer,
    NodeToolbar,
    Press,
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
      <div
        wlFlow
        class="angular-flow"
        [width]="frame.width"
        [height]="frame.height"
        fitView
        (paneClick)="heard.set(heard() + ' pane')"
      >
        <div wlPane></div>
        <div wlViewport>
          <svg wlEdgeLayer>
            @for (link of links; track link.id) {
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
              @defer (hydrate on interaction) {
                <wl-node-resizer />
              }
              {{ task.id }}
              <i class="dot" wlHandle type="target" position="left"></i>
              <i class="dot" wlHandle type="source" position="right"></i>
              <wl-node-toolbar [isVisible]="true">
                @defer (hydrate on interaction) {
                  <app-press [name]="'Tool of ' + task.id" />
                }
              </wl-node-toolbar>
            </section>
          }
        </div>
        <div wlPortalOutlet="root"></div>
        <wl-edge-toolbar edgeId="one-two" [isVisible]="true" x="210" y="85">
          @defer (hydrate on interaction) {
            <app-press name="Tool of one-two" />
          }
        </wl-edge-toolbar>
        @defer (hydrate when background()) {
          <wl-background variant="lines" />
        }
        @defer (hydrate on interaction) {
          <wl-controls />
        }
        @defer (hydrate on interaction) {
          <wl-minimap pannable zoomable (minimapClick)="heard.set(heard() + ' minimap')" />
        }
      </div>
    </div>
    <button type="button" (click)="background.set(true)">Hydrate the background</button>
    <output>heard:{{ heard() }}</output>
  `,
})
export class DeferredHeadlessParts {
  protected readonly frame = frame;
  protected readonly background = signal(false);
  protected readonly heard = signal('');
  protected readonly tasks = tasks();
  protected readonly links = links();
}
