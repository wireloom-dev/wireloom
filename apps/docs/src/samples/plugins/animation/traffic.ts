import { Component, computed, signal } from '@angular/core';
import { BaseEdge, Wireloom, getBezierPath, injectEdgeContext, type Edge, type Node } from '@wireloom/core';
import { WlAlongPath } from '@wireloom/plugins/animation';

// A marker of your own: any SVG element with `[wlAlongPath]`.
@Component({
  selector: 'g[appTrafficEdge]',
  imports: [BaseEdge, WlAlongPath],
  template: `
    <svg:g wlBaseEdge [path]="path()" />
    <svg:path d="M-6,-4 L6,0 L-6,4 Z" [wlAlongPath]="path()" [wlAlongDuration]="1200" />
  `,
})
export class TrafficEdge {
  private readonly edge = injectEdgeContext();

  protected readonly path = computed(
    () =>
      getBezierPath({
        sourceX: this.edge.sourceX(),
        sourceY: this.edge.sourceY(),
        sourcePosition: this.edge.sourcePosition(),
        targetX: this.edge.targetX(),
        targetY: this.edge.targetY(),
        targetPosition: this.edge.targetPosition(),
      })[0],
  );
}

@Component({
  selector: 'app-traffic',
  imports: [Wireloom],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" fitView />`,
})
export class Traffic {
  protected readonly edgeTypes = { traffic: TrafficEdge };
  protected readonly nodes = signal<Node[]>([
    { id: 'in', position: { x: 0, y: 0 }, data: { label: 'In' } },
    { id: 'out', position: { x: 0, y: 160 }, data: { label: 'Out' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'pipe', source: 'in', target: 'out', type: 'traffic' }]);
}
