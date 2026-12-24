import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { ControlButton, Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { ToolbarNode } from './toolbar-node';

/**
 * The additional components where a scan and a name check see them: the controls in both orientations
 * with added buttons, of which one is disabled, the minimap, a node toolbar and a resizer.
 */
@Component({
  selector: 'app-components',
  imports: [ControlButton, Controls, MiniMap, Wireloom],
  template: `
    <wire-loom id="parts" [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes">
      <wl-controls position="top-left" orientation="horizontal" [fitViewOptions]="{ duration: 1000 }">
        <wl-control-button command="selection.delete" ariaLabel="Remove the selection">x</wl-control-button>
        <wl-control-button ariaLabel="Help">?</wl-control-button>
      </wl-controls>
      <wl-controls position="bottom-left">
        <wl-control-button command="selection.delete">x</wl-control-button>
      </wl-controls>
      <wl-minimap pannable zoomable />
    </wire-loom>
  `,
  host: { style: 'display: block; height: 100vh' },
})
export class Components {
  protected readonly nodeTypes = { tools: ToolbarNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'tools', data: { label: 'Alpha' }, position: { x: 250, y: 150 }, width: 150, height: 40 },
    { id: 'b', data: { label: 'Beta' }, position: { x: 250, y: 300 } },
    { id: 'c', data: { label: 'Gamma' }, position: { x: 500, y: 300 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', source: 'a', target: 'b', animated: true },
    { id: 'b-c', source: 'b', target: 'c', label: 'label' },
  ]);
}
