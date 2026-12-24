import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Channels, type Channel } from './channels';
import { ChannelNode, MixedNode, RgbEdge } from './rgb-parts';

const channel = (id: string, color: Channel, x: number, y: number): Node => ({
  id,
  type: 'rgb',
  data: { color },
  position: { x, y },
});

const edge = (source: string, color: Channel): Edge => ({
  id: `e${source}-4`,
  type: 'rgb',
  data: { color },
  source,
  target: '4',
  animated: true,
});

/** Three sliders mix a colour. The values are shown on the edges that carry them. */
@Component({
  selector: 'app-advanced-rgb-flow',
  imports: [Wireloom],
  providers: [Channels],
  template: `
    <div class="advanced rgb-page">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" [edgeTypes]="edgeTypes" />
    </div>
  `,
  styles: `
    .rgb-page .card {
      text-transform: uppercase;
    }
    .rgb-page .mixed {
      color: #fff;
    }
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class RgbFlow {
  protected readonly nodeTypes = { rgb: ChannelNode, 'rgb-output': MixedNode };
  protected readonly edgeTypes = { rgb: RgbEdge };
  protected readonly nodes = signal<Node[]>([
    channel('1', 'red', -25, 50),
    channel('2', 'green', 50, -100),
    channel('3', 'blue', 0, 200),
    { id: '4', type: 'rgb-output', data: {}, position: { x: 400, y: 50 } },
  ]);
  protected readonly edges = signal<Edge[]>([edge('1', 'red'), edge('2', 'green'), edge('3', 'blue')]);
}
