import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type AriaLabelConfig, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

/**
 * What assistive technology reads is configured with `ariaLabelConfig`; a node can have a role and attributes of
 * its own. Tab moves the focus from node to node, and `autoPanOnNodeFocus` brings a node outside of the view in.
 */
@Component({
  selector: 'app-a11y',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  template: `
    <wire-loom
      [defaultNodes]="nodes"
      [defaultEdges]="edges"
      [ariaLabelConfig]="labels"
      [autoPanOnNodeFocus]="autoPan()"
      [selectNodesOnDrag]="false"
      elevateEdgesOnSelect
      [elevateNodesOnSelect]="false"
      [nodeDragThreshold]="0"
    >
      <wl-background variant="dots" />
      <wl-minimap />
      <wl-controls />
      <wl-panel position="top-right">
        <label>
          <input type="checkbox" [checked]="autoPan()" (change)="autoPan.set(box.checked)" #box />
          autoPanOnNodeFocus
        </label>
      </wl-panel>
    </wire-loom>
  `,
})
export default class A11y {
  protected readonly autoPan = signal(true);
  protected readonly labels: Partial<AriaLabelConfig> = {
    'node.a11yDescription.default': 'Custom Node Desc.',
    'node.a11yDescription.keyboardDisabled': 'Custom Keyboard Desc.',
    'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) =>
      `Custom Moved selected node ${direction}. New position, x: ${String(x)}, y: ${String(y)}`,
    'edge.a11yDescription.default': 'Custom Edge Desc.',
    'controls.ariaLabel': 'Custom Controls Aria Label',
    'controls.zoomIn.ariaLabel': 'Custom Zoom in',
    'controls.zoomOut.ariaLabel': 'Custom Zoom Out',
    'controls.fitView.ariaLabel': 'Custom Fit View',
    'controls.interactive.ariaLabel': 'Custom Toggle Interactivity',
    'minimap.ariaLabel': 'Custom Aria Label',
  };
  protected readonly nodes: Node[] = [
    {
      id: '1',
      type: 'input',
      data: { label: 'A11y Node 1' },
      position: { x: 250, y: 5 },
      domAttributes: { 'aria-roledescription': 'A11y Node' },
    },
    { id: '2', data: { label: 'Node 2' }, position: { x: 1000, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 100, y: 100 }, ariaRole: 'button' },
    { id: '4', data: { label: 'Node 4' }, position: { x: 300, y: 100 } },
    { id: '5', data: { label: 'Node 5' }, position: { x: 400, y: 200 } },
    { id: '6', data: { label: 'Node 6' }, position: { x: -1000, y: 200 } },
  ];
  protected readonly edges: Edge[] = [
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
    { id: 'e1-4', source: '1', target: '4' },
    { id: 'e4-5', source: '4', target: '5' },
    { id: 'e3-6', source: '3', target: '6' },
  ];
}
