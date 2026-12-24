import { Component, signal } from '@angular/core';
import { WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport } from '@wireloom/primitives';

@Component({
  selector: 'app-from-foblex',
  imports: [WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  // f-flow and f-canvas become wlFlow, wlPane and wlViewport.
  template: `
    <div wlFlow (connect)="link($event)">
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          @for (link of links(); track link.id) {
            <g wlEdge [id]="link.id" [source]="link.source" [target]="link.target" #edge="wlEdge">
              <path [attr.d]="edge.path()" />
            </g>
          }
        </svg>
        <div wlNode id="a" [(position)]="a">A <i wlHandle type="source" position="right"></i></div>
        <div wlNode id="b" [(position)]="b">B <i wlHandle type="target" position="left"></i></div>
      </div>
    </div>
  `,
})
export class FromFoblex {
  protected readonly a = signal({ x: 0, y: 0 });
  protected readonly b = signal({ x: 220, y: 60 });
  protected readonly links = signal<{ id: string; source: string; target: string }[]>([]);

  protected link({ source, target }: { source: string; target: string }): void {
    this.links.update((links) => [...links, { id: `${source}-${target}`, source, target }]);
  }
}
