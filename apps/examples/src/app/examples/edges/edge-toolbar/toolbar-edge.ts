import { Component, computed } from '@angular/core';
import {
  BaseEdge,
  WlNoPan,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  injectEdgeContext,
  injectFlow,
  type Edge,
} from '@wireloom/core';
import { EdgeToolbar } from '@wireloom/core/edge-toolbar';

/** An edge says which path it is, and where its toolbar is seen from the middle of it. */
export type EdgeWithToolbar = Edge<{
  shape: 'bezier' | 'smoothstep' | 'straight';
  alignX: 'left' | 'center' | 'right';
  alignY: 'top' | 'center' | 'bottom';
}>;

/** An edge with a toolbar. The toolbar keeps its size at every zoom. */
@Component({
  selector: 'g[appToolbarEdge]',
  imports: [BaseEdge, EdgeToolbar, WlNoPan],
  template: `
    <svg:g wlBaseEdge [path]="path().path" />
    <wl-edge-toolbar
      [isVisible]="true"
      [x]="path().x"
      [y]="path().y"
      [alignX]="edge.data()?.alignX ?? 'center'"
      [alignY]="edge.data()?.alignY ?? 'center'"
    >
      <button type="button" wlNoPan [attr.aria-label]="'Delete edge ' + edge.id()" (click)="remove()">Delete</button>
    </wl-edge-toolbar>
  `,
})
export class ToolbarEdge {
  protected readonly edge = injectEdgeContext<EdgeWithToolbar>();
  private readonly flow = injectFlow();

  protected readonly path = computed(() => {
    const ends = {
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      sourcePosition: this.edge.sourcePosition(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
      targetPosition: this.edge.targetPosition(),
    };
    const shape = this.edge.data()?.shape;
    const get = shape === 'smoothstep' ? getSmoothStepPath : shape === 'straight' ? getStraightPath : getBezierPath;
    const [path, x, y] = get(ends);
    return { path, x, y };
  });

  protected remove(): void {
    void this.flow.deleteElements({ edges: [{ id: this.edge.id() }] });
  }
}
