import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlClipboard } from '@wireloom/plugins/clipboard';
import { WlHistory } from '@wireloom/plugins/history';
import { ClipboardTools } from './clipboard-tools';
import { TextNode } from './text-node';

/**
 * Two flows that share a clipboard. Click a node and use the buttons or the keys; copy in one flow and paste in the
 * other, or in another tab. With the `tabindex` a click beside the nodes gives a flow the focus, and so the keys. A paste is one step, which `wlHistory` takes back.
 */
@Component({
  selector: 'app-clipboard-copy-paste',
  imports: [Background, ClipboardTools, Panel, WlClipboard, WlHistory, Wireloom],
  template: `<div class="two-flows">
    <wire-loom
      wlClipboard
      wlHistory
      id="left"
      keyScope="element"
      tabindex="-1"
      fitView
      [fitViewOptions]="{ maxZoom: 1 }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left"><app-clipboard-tools /></wl-panel>
    </wire-loom>
    <wire-loom
      wlClipboard
      wlHistory
      id="right"
      keyScope="element"
      tabindex="-1"
      [nodeTypes]="nodeTypes"
      [(nodes)]="others"
    >
      <wl-background />
      <wl-panel position="top-left"><app-clipboard-tools /></wl-panel>
    </wire-loom>
  </div>`,
  styleUrl: './clipboard-copy-paste.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ClipboardCopyPaste {
  protected readonly nodeTypes: NodeTypes = { text: TextNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'team', type: 'group', data: {}, position: { x: 0, y: 0 }, width: 360, height: 140 },
    { id: 'ada', type: 'text', parentId: 'team', data: { text: 'Ada' }, position: { x: 20, y: 50 } },
    { id: 'alan', type: 'text', parentId: 'team', data: { text: 'Alan' }, position: { x: 200, y: 50 } },
    { id: 'grace', type: 'text', data: { text: 'Grace' }, position: { x: 100, y: 240 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'ada-alan', source: 'ada', target: 'alan' },
    { id: 'alan-grace', source: 'alan', target: 'grace' },
  ]);
  protected readonly others = signal<Node[]>([
    { id: 'ada', type: 'text', data: { text: 'Another Ada' }, position: { x: 40, y: 320 } },
  ]);
}
