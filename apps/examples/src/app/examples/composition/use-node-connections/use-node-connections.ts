import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { Wireloom, Panel, type DefaultEdgeOptions, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { ConnectionLog } from './connection-log';
import { MultiHandleNode, SingleHandleNode } from './handle-nodes';

const node = (id: string, type: string, x: number, y: number): Node => ({ id, type, data: {}, position: { x, y } });

/**
 * The hook `useNodeConnections()` is `injectNodeConnections()`. Every handle counts its own connections and
 * tells when one comes or goes.
 */
@Component({
  selector: 'app-composition-use-node-connections',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [ConnectionLog],
  template: `
    <div class="composition counted-page">
      <wire-loom
        fitView
        [fitViewOptions]="{ padding: { top: '40px', bottom: '170px', x: '30px' } }"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [minZoom]="0.3"
        [maxZoom]="2"
        [defaultEdgeOptions]="edgeOptions"
      >
        <wl-minimap />
        <wl-controls />
        <wl-background />
        <wl-panel position="top-left"
          ><output class="readout">{{ log.last() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styles: `
    .counted-page .card {
      display: block;
      min-width: 70px;
      min-height: 30px;
      background: #333;
      color: #fff;
      text-align: center;
    }
    .counted-page .count {
      display: block;
      margin-top: -5px;
      font-size: 9px;
      pointer-events: none;
    }
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseNodeConnections {
  protected readonly log = inject(ConnectionLog);
  protected readonly nodeTypes = { single: SingleHandleNode, multi: MultiHandleNode };
  protected readonly edgeOptions: DefaultEdgeOptions = { animated: true };

  protected readonly nodes = signal<Node[]>([
    node('1', 'single', 0, 0),
    node('2', 'single', 200, -100),
    node('3', 'single', 200, 100),
    node('4', 'multi', 400, 0),
    node('5', 'multi', 600, -100),
    node('6', 'multi', 600, 100),
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3' },
    { id: 'e4a-5', source: '4', sourceHandle: 's1', target: '5' },
    { id: 'e4b-6', source: '4', sourceHandle: 's2', target: '6' },
  ]);
}
