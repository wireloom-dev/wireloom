import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { box, frame } from '../graph';

const columns = 40;
const count = 1000;

/** A thousand nodes in a chain, to know what a render costs. */
@Component({
  selector: 'app-large',
  imports: [Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [width]="frame.width"
        [height]="frame.height"
        minZoom="0.01"
        fitView
      />
    </div>
  `,
})
export class Large {
  protected readonly frame = frame;
  protected readonly nodes = signal<Node[]>(
    Array.from({ length: count }, (_, at) => box(String(at), (at % columns) * 200, Math.floor(at / columns) * 100)),
  );
  protected readonly edges = signal<Edge[]>(
    Array.from({ length: count - 1 }, (_, at) => ({
      id: `e${String(at)}`,
      source: String(at),
      target: String(at + 1),
    })),
  );
}
