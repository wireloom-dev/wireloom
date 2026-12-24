import { Component, ViewEncapsulation, signal } from '@angular/core';
import { MarkerType, Panel, Wireloom, type ColorMode, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlHistory } from '@wireloom/plugins/history';
import { shapeHandles, shapeNodeTypes, type ShapeType } from '@wireloom/plugins/shapes';

/** A node of a shape. Its `handles` let the server draw the edges before anything is measured. */
function shape(type: ShapeType, id: string, x: number, y: number, label: string, size = [150, 80]): Node {
  const [width = 150, height = 80] = size;
  return { id, type, position: { x, y }, width, height, handles: shapeHandles(type, width, height), data: { label } };
}

const edge = (source: string, target: string, sourceHandle: string, targetHandle: string): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  sourceHandle,
  targetHandle,
  markerEnd: { type: MarkerType.ArrowClosed },
});

/**
 * Every shape of `@wireloom/plugins/shapes` as a flowchart. Double click a shape, or focus it and press Enter or
 * F2, to edit its text. Select one to resize it. Locked, nothing can be changed.
 */
@Component({
  selector: 'app-shapes-flowchart',
  imports: [Background, Panel, WlHistory, Wireloom],
  template: `
    <wire-loom
      #history="wlHistory"
      wlHistory
      fitView
      [fitViewOptions]="{ maxZoom: 1, padding: 0.1 }"
      [minZoom]="0.2"
      [forceColorMode]="colorMode()"
      [nodesDraggable]="!locked()"
      [nodesConnectable]="!locked()"
      [elementsSelectable]="!locked()"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left">
        <button type="button" [attr.aria-pressed]="locked()" (click)="locked.set(!locked())">locked</button>
        <button type="button" [attr.aria-pressed]="colorMode() === 'dark'" (click)="toggleColors()">dark</button>
        <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">undo</button>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    app-shapes-flowchart wl-panel {
      display: flex;
      gap: 4px;
    }
    app-shapes-flowchart [aria-pressed='true'] {
      font-weight: 700;
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export default class ShapesFlowchart {
  protected readonly nodeTypes = shapeNodeTypes;
  protected readonly locked = signal(false);
  protected readonly colorMode = signal<ColorMode>('light');
  protected readonly nodes = signal<Node[]>([
    shape('stadium', 'start', 180, 0, 'Start', [150, 50]),
    shape('parallelogram', 'input', 180, 110, 'Read order'),
    shape('diamond', 'check', 180, 250, 'In stock?', [150, 100]),
    shape('rectangle', 'pack', 180, 420, 'Pack'),
    shape('rounded', 'order', 420, 260, 'Order more'),
    shape('cylinder', 'store', 420, 90, 'Orders', [120, 100]),
    shape('hexagon', 'prepare', 180, 560, 'Print label'),
    shape('ellipse', 'end', 180, 700, 'Done', [150, 70]),
    shape('triangle', 'warn', 440, 420, 'Late', [110, 100]),
    shape('note', 'note', -40, 250, 'Counted each night.', [160, 110]),
    shape('annotation', 'remark', 370, 560, 'One label for each parcel.', [170, 50]),
    { id: 'title', type: 'text', position: { x: -40, y: 0 }, data: { label: 'Order handling' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    edge('start', 'input', 'bottom', 'top'),
    edge('input', 'check', 'bottom', 'top'),
    edge('input', 'store', 'right', 'left'),
    edge('check', 'pack', 'bottom', 'top'),
    edge('check', 'order', 'right', 'left'),
    edge('pack', 'prepare', 'bottom', 'top'),
    edge('prepare', 'end', 'bottom', 'top'),
  ]);

  protected toggleColors(): void {
    this.colorMode.update((mode) => (mode === 'dark' ? 'light' : 'dark'));
  }
}
