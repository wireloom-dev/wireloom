import { Component, computed, signal } from '@angular/core';
import { Panel, SelectionMode, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';

/**
 * The keys and buttons of a design tool: a drag on the pane draws a selection box, the middle and right buttons
 * and the wheel pan, Meta zooms with the wheel, and Meta or Shift add to a selection.
 */
@Component({
  selector: 'app-figma',
  imports: [Background, Controls, Panel, Wireloom],
  template: `
    <wire-loom
      [defaultNodes]="nodes"
      [defaultEdges]="edges"
      selectionOnDrag
      [selectionMode]="selectionMode()"
      [panOnDrag]="[1, 2]"
      panOnScroll
      [paneDragThreshold]="1"
      zoomActivationKeyCode="Meta"
      [multiSelectionKeyCode]="['Meta', 'Shift']"
      [selectNodesOnDrag]="false"
      (paneContextMenu)="$event.preventDefault()"
      (selectionContextMenu)="$event.event.preventDefault()"
      fitView
      [fitViewOptions]="{ maxZoom: 1.5 }"
    >
      <wl-background variant="cross" />
      <wl-controls />
      <wl-panel position="top-right">
        <label>
          <input type="checkbox" [checked]="partial()" (change)="partial.set(box.checked)" #box />
          the box selects what it touches
        </label>
        <input type="text" aria-label="Name" placeholder="name" />
      </wl-panel>
    </wire-loom>
  `,
})
export default class Figma {
  protected readonly partial = signal(true);
  protected readonly selectionMode = computed(() => (this.partial() ? SelectionMode.Partial : SelectionMode.Full));
  protected readonly nodes: Node[] = [
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ];
  protected readonly edges: Edge[] = [
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ];
}
