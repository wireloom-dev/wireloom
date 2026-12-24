import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlHelperLines } from '@wireloom/plugins/helper-lines';
import { BoxNode } from './box-node';

/**
 * Drag a node near another one, or resize a selected one. It snaps to edges, centres and equal gaps, and guides show
 * what is in line. Hold Alt to move freely.
 */
@Component({
  selector: 'app-helper-lines',
  imports: [Background, Panel, WlHelperLines, Wireloom],
  template: `
    <wire-loom
      [wlHelperLines]="on()"
      [helperLinesTolerance]="8"
      fitView
      [fitViewOptions]="{ maxZoom: 1 }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left">
        <label><input type="checkbox" [checked]="on()" (change)="on.set(!on())" /> helper lines</label>
      </wl-panel>
    </wire-loom>
  `,
  styleUrl: './helper-lines.css',
  encapsulation: ViewEncapsulation.None,
})
export default class HelperLines {
  protected readonly on = signal(true);
  protected readonly nodeTypes: NodeTypes = { box: BoxNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'title', type: 'box', data: { label: 'Title' }, position: { x: 0, y: 0 }, width: 200, height: 50 },
    { id: 'image', type: 'box', data: { label: 'Image' }, position: { x: 260, y: 0 }, width: 140, height: 110 },
    { id: 'text', type: 'box', data: { label: 'Text' }, position: { x: 37, y: 170 }, width: 160, height: 60 },
    { id: 'area', type: 'group', data: {}, position: { x: 460, y: 0 }, width: 220, height: 240 },
    {
      id: 'inside',
      type: 'box',
      data: { label: 'Stays inside' },
      position: { x: 31, y: 90 },
      width: 120,
      height: 50,
      parentId: 'area',
      extent: 'parent',
    },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
