import { Component, ViewEncapsulation } from '@angular/core';
import { Wireloom, type Align, type Node, type Position } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { SelectionToolbar } from './selection-toolbar';
import { ToolbarNode } from './toolbar-node';

const positions: readonly Position[] = ['top', 'right', 'bottom', 'left'];
const alignments: readonly Align[] = ['start', 'center', 'end'];

/**
 * `<wl-node-toolbar>` from `@wireloom/core/node-toolbar`, on every side and with every alignment, and one
 * toolbar for a selection of several nodes.
 */
@Component({
  selector: 'app-nodes-node-toolbar',
  imports: [Background, Controls, MiniMap, SelectionToolbar, Wireloom],
  template: `
    <div class="nodes toolbar-page">
      <wire-loom
        fitView
        [defaultNodes]="initialNodes"
        [defaultEdges]="[]"
        [nodeTypes]="nodeTypes"
        [nodeOrigin]="[0.5, 0.5]"
        [minZoom]="0.2"
        [maxZoom]="4"
      >
        <wl-background variant="dots" />
        <wl-minimap />
        <wl-controls />
        <app-selection-toolbar />
      </wire-loom>
    </div>
  `,
  styles: `
    .toolbar-page .boxed {
      width: 150px;
      padding: 10px;
      border: 1px solid #222;
      border-radius: 3px;
      background: #fff;
      color: #222;
      font-size: 12px;
      text-align: center;
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class NodeToolbarExample {
  protected readonly nodeTypes = { withToolbar: ToolbarNode };

  protected readonly initialNodes: Node[] = [
    {
      id: 'selected',
      type: 'withToolbar',
      data: { label: 'toolbar top', position: 'top' },
      position: { x: 0, y: -200 },
      className: 'boxed',
    },
    ...positions.flatMap((position, column) =>
      alignments.map((align, row) => ({
        id: `node-${align}-${position}`,
        type: 'withToolbar',
        data: { label: `toolbar ${position} ${align}`, position, align, visible: true },
        position: { x: column * 300, y: row * 100 },
        className: 'boxed',
      })),
    ),
  ];
}
