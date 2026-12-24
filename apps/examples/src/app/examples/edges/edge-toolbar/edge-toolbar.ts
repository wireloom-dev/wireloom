import { Component, signal } from '@angular/core';
import { Wireloom, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { ToolbarEdge, type EdgeWithToolbar } from './toolbar-edge';

/** A `<wl-edge-toolbar>` in a custom edge, aligned in three ways to the middle of the edge. */
@Component({
  selector: 'app-edge-toolbar',
  imports: [Background, Controls, MiniMap, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" [minZoom]="0.2" [maxZoom]="4" fitView>
      <wl-background variant="dots" />
      <wl-minimap />
      <wl-controls />
    </wire-loom>
  `,
})
export default class EdgeToolbarExample {
  protected readonly edgeTypes = { toolbar: ToolbarEdge };
  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node 1' }, position: { x: 0, y: 0 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 150 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 200, y: 0 } },
  ]);
  protected readonly edges = signal<EdgeWithToolbar[]>([
    {
      id: 'e1-2',
      source: '1',
      target: '2',
      type: 'toolbar',
      data: { shape: 'smoothstep', alignX: 'left', alignY: 'bottom' },
    },
    {
      id: 'e3-2',
      source: '3',
      target: '2',
      type: 'toolbar',
      data: { shape: 'bezier', alignX: 'right', alignY: 'bottom' },
    },
    {
      id: 'e1-3',
      source: '1',
      target: '3',
      type: 'toolbar',
      data: { shape: 'straight', alignX: 'center', alignY: 'center' },
    },
  ]);
}
