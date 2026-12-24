import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Controls } from '@wireloom/core/controls';
import { Background } from '@wireloom/core/background';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlDropZone, WlNodeSource, type NodeSourceItem } from '@wireloom/plugins/dnd';
import { WlGrouping } from '@wireloom/plugins/grouping';
import { WlHistory } from '@wireloom/plugins/history';

/**
 * A palette beside a flow. Drag an item onto the canvas with a mouse, a finger or a pen, or focus it and press Enter.
 * A node dropped on the group becomes its child, and `Mod+z` takes a drop back.
 */
@Component({
  selector: 'app-drag-and-drop',
  imports: [Background, Controls, WlDropZone, WlGrouping, WlHistory, WlNodeSource, Wireloom],
  template: `<div class="dnd-page">
    <aside class="dnd-palette" aria-label="Palette">
      @for (item of palette; track item.label) {
        <button type="button" [wlNodeSource]="item.node" nodeSourceTouchAction="pan-y">{{ item.label }}</button>
      }
    </aside>
    <wire-loom wlDropZone wlGrouping wlHistory [(nodes)]="nodes" [(edges)]="edges">
      <wl-background />
      <wl-controls />
    </wire-loom>
  </div>`,
  styleUrl: './drag-and-drop.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DragAndDrop {
  protected readonly palette: readonly { readonly label: string; readonly node: NodeSourceItem }[] = [
    { label: 'Input', node: { type: 'input', data: { label: 'Input' } } },
    { label: 'Task', node: { type: 'default', data: { label: 'Task' } } },
    { label: 'Output', node: { type: 'output', data: { label: 'Output' } } },
  ];
  protected readonly nodes = signal<Node[]>([
    { id: 'start', type: 'input', data: { label: 'Start' }, position: { x: 40, y: 20 } },
    { id: 'team', type: 'group', data: {}, position: { x: 40, y: 140 }, width: 320, height: 160 },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
