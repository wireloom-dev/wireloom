import { Component, signal } from '@angular/core';
import { Wireloom, type ColorMode, type Edge, type Node } from '@wireloom/core';

@Component({
  selector: 'app-branded-flow',
  imports: [Wireloom],
  // Custom properties are inherited, so set them on any ancestor of the flow.
  styles: `
    :host {
      display: block;
      height: 400px;
      --xy-node-border-radius: 10px;
      --xy-edge-stroke: #7a3cff;
      --xy-handle-background-color: #7a3cff;
    }
  `,
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" [forceColorMode]="mode()" fitView />`,
})
export class BrandedFlow {
  protected readonly mode = signal<ColorMode | undefined>('dark');
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Brand' }, className: 'brand' },
    { id: 'b', position: { x: 0, y: 140 }, data: { label: 'Colours' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);
}
