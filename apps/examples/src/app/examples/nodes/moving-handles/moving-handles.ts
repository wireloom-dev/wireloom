import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type DefaultEdgeOptions, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MovingHandleNode } from './moving-handle-node';

/** Handles that move at run time. Drag from the input node, and the target handles come to meet you. */
@Component({
  selector: 'app-nodes-moving-handles',
  imports: [Background, Controls, Wireloom],
  template: `
    <div class="nodes moving-page">
      <wire-loom
        fitView
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [minZoom]="0.2"
        [defaultEdgeOptions]="edgeOptions"
      >
        <wl-controls />
        <wl-background />
      </wire-loom>
    </div>
  `,
  styles: `
    .moving-page .targets {
      position: absolute;
      top: 0;
      left: 0;
      display: flex;
      flex-direction: column;
      justify-content: space-around;
      height: 100%;
    }
    .moving-page .targets wl-handle {
      position: relative;
      top: 0;
      transition: transform 0.5s;
    }
    .moving-page .body {
      padding: 10px;
      border: 1px solid #ddd;
      background: #f4f4f4;
      color: #222;
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class MovingHandles {
  protected readonly nodeTypes = { movingHandle: MovingHandleNode };
  protected readonly edgeOptions: DefaultEdgeOptions = { animated: true };

  protected readonly nodes = signal<Node[]>([
    { id: 'input', type: 'input', data: { label: 'input' }, position: { x: -300, y: 0 }, sourcePosition: 'right' },
    ...Array.from({ length: 10 }, (_, index) => ({
      id: String(index),
      type: 'movingHandle',
      data: {},
      position: { x: 0, y: index * 60 },
    })),
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
