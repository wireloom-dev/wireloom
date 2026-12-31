import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';

@Component({
  selector: 'app-shadow-flow',
  imports: [Wireloom],
  encapsulation: ViewEncapsulation.ShadowDom,
  // The styles of the page stop at the shadow root, so the stylesheet of the kit is loaded here.
  styles: `
    @import '@wireloom/core/styles/style.css';

    :host {
      display: block;
      height: 400px;
    }
  `,
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView />`,
})
export class ShadowFlow {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Apart' } },
    { id: 'b', position: { x: 0, y: 140 }, data: { label: 'From the page' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);
}
