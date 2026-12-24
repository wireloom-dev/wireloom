import { Component, computed, signal } from '@angular/core';
import {
  BaseEdge,
  EdgeLabel,
  Wireloom,
  WlNoDrag,
  WlNoPan,
  getBezierPath,
  injectEdgeContext,
  injectFlow,
  type Edge,
  type Node,
} from '@wireloom/core';

// An edge is drawn in SVG: the component sits on a `g` element ...
@Component({
  selector: 'g[appButtonEdge]',
  imports: [BaseEdge, EdgeLabel, WlNoDrag, WlNoPan],
  // ... and every element at the root of its template has the `svg:` prefix.
  template: `
    <svg:g wlBaseEdge [path]="path()[0]" [markerEnd]="edge.markerEnd()" />
    <wl-edge-label [x]="path()[1]" [y]="path()[2]">
      <button type="button" wlNoDrag wlNoPan aria-label="Remove the edge" (click)="remove()">x</button>
    </wl-edge-label>
  `,
})
export class ButtonEdge {
  protected readonly edge = injectEdgeContext();
  private readonly flow = injectFlow();

  protected readonly path = computed(() =>
    getBezierPath({
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      sourcePosition: this.edge.sourcePosition(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
      targetPosition: this.edge.targetPosition(),
    }),
  );

  protected remove(): void {
    void this.flow.deleteElements({ edges: [{ id: this.edge.id() }] });
  }
}

@Component({
  selector: 'app-pipes',
  imports: [Wireloom],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" fitView />`,
})
export class Pipes {
  protected readonly edgeTypes = { button: ButtonEdge };
  protected readonly nodes = signal<Node[]>([
    { id: 'in', position: { x: 0, y: 0 }, data: { label: 'In' } },
    { id: 'out', position: { x: 0, y: 160 }, data: { label: 'Out' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'pipe', type: 'button', source: 'in', target: 'out' }]);
}
