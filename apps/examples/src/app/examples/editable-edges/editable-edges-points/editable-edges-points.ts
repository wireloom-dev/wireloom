import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlEditableEdges } from '@wireloom/plugins/editable-edges';
import { WlHistory } from '@wireloom/plugins/history';

const node = (id: string, label: string, x: number, y: number): Node => ({ id, position: { x, y }, data: { label } });

/** Edges with control points in the three interpolations, with undo. One edge may not be edited. */
@Component({
  selector: 'app-editable-edges-points',
  imports: [Background, Panel, WlEditableEdges, WlHistory, Wireloom],
  template: `
    <wire-loom
      wlEditableEdges
      wlHistory
      #history="wlHistory"
      [canEditEdge]="canEdit"
      [(nodes)]="nodes"
      [(edges)]="edges"
      edgesReconnectable
      [snapToGrid]="snap()"
      [snapGrid]="[20, 20]"
      fitView
      [fitViewOptions]="{ maxZoom: 1, padding: 0.15 }"
    >
      <wl-background />
      <wl-panel position="top-left" class="editable-edges-tools">
        <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">Undo</button>
        <button type="button" [disabled]="!history.canRedo()" (click)="history.redo()">Redo</button>
        <button type="button" [attr.aria-pressed]="snap()" (click)="snap.set(!snap())">Snap</button>
        <output>{{ count() }} points</output>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    .editable-edges-tools {
      display: flex;
      gap: 6px;
      align-items: center;
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export default class EditableEdgesPointsExample {
  protected readonly snap = signal(false);
  protected readonly nodes = signal<Node[]>([
    node('1', 'Order', 0, 0),
    node('2', 'Check', 320, 0),
    node('3', 'Pack', 0, 260),
    node('4', 'Ship', 320, 260),
    node('5', 'Archive', 640, 260),
  ]);
  protected readonly edges = signal<Edge[]>([
    {
      id: 'linear',
      source: '1',
      target: '3',
      type: 'editable-linear',
      label: 'linear',
      pathOptions: {
        points: [
          { x: 75, y: 100 },
          { x: -60, y: 160 },
        ],
      },
    },
    {
      id: 'catmull-rom',
      source: '1',
      target: '4',
      type: 'editable-catmull-rom',
      label: 'Catmull-Rom',
      selected: true,
      pathOptions: {
        points: [
          { x: 180, y: 90 },
          { x: 220, y: 190 },
        ],
      },
    },
    { id: 'bezier', source: '2', target: '4', type: 'editable-bezier', label: 'bezier' },
    {
      id: 'fixed',
      source: '2',
      target: '5',
      type: 'editable-bezier',
      label: 'fixed',
      data: { fixed: true },
      pathOptions: { points: [{ x: 660, y: 110 }] },
    },
  ]);
  protected readonly count = computed(() =>
    this.edges().reduce((sum, { pathOptions }) => sum + (pathOptions?.points?.length ?? 0), 0),
  );
  protected readonly canEdit = ({ data }: Edge): boolean => data?.['fixed'] !== true;
}
