import { Component, computed, inject, signal } from '@angular/core';
import {
  WlConnectionLine,
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlPane,
  WlPortal,
  WlPortalOutlet,
  WlResizeControl,
  WlViewport,
  type Connection,
} from '@wireloom/core';
import { frame } from '../graph';
import { links, tasks } from '../headless-graph';

/** An edge of the application: a line, and a label in the layer of the labels. */
@Component({
  selector: 'g[appLink]',
  imports: [WlPortal],
  hostDirectives: [{ directive: WlEdge, inputs: ['id', 'source', 'target'] }],
  template: `
    <svg:path class="link" [attr.d]="edge.path()" />
    <span *wlPortal="'edge-labels'" class="tag" [style.transform]="place()">{{ edge.id() }}</span>
  `,
})
class LinkView {
  protected readonly edge = inject(WlEdge);
  protected readonly place = computed(() => {
    const { x, y } = this.edge.labelPosition();
    return `translate(-50%, -50%) translate(${String(x)}px, ${String(y)}px)`;
  });
}

/** A flow written with the headless directives, of which everything is known before a browser sees it. */
@Component({
  selector: 'app-headless',
  imports: [
    LinkView,
    WlConnectionLine,
    WlEdgeLayer,
    WlFlow,
    WlHandle,
    WlNode,
    WlPane,
    WlPortalOutlet,
    WlResizeControl,
    WlViewport,
  ],
  template: `
    <div class="frame">
      <div wlFlow [width]="frame.width" [height]="frame.height" fitView (connect)="link($event)">
        <div wlPane></div>
        <div wlViewport>
          <svg wlEdgeLayer>
            @for (link of links(); track link.id) {
              <svg:g appLink [id]="link.id" [source]="link.from" [target]="link.to" />
            }
            <svg:g wlConnectionLine #line="wlConnectionLine"><svg:path class="link" [attr.d]="line.path()" /></svg:g>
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
              <b class="corner" wlResizeControl position="bottom-right"></b>
            </section>
          }
        </div>
      </div>
    </div>
  `,
})
export class Headless {
  protected readonly frame = frame;
  protected readonly tasks = tasks();
  protected readonly links = signal(links());

  protected link({ source, target }: Connection): void {
    this.links.update((links) => [...links, { id: `${source}-${target}`, from: source, to: target }]);
  }
}
