import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { shapeHandles, shapeNodeTypes, type ShapeType } from './public-api';

const shape = (id: string, type: ShapeType, x: number, width: number, height: number): Node => ({
  id,
  type,
  position: { x, y: 20 },
  width,
  height,
  handles: shapeHandles(type, width, height),
  data: { label: id },
});

export const serverTemplate = `<wire-loom
    style="display: block; width: 900px; height: 400px"
    [nodeTypes]="types"
    [(nodes)]="nodes"
    [(edges)]="edges"
  />`;

/** A page the server renders: shapes with a size, one with an initial size and one without. */
@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: serverTemplate,
  encapsulation: ViewEncapsulation.None,
})
export class ServerPage {
  readonly types = shapeNodeTypes;
  readonly nodes = signal<Node[]>([
    shape('p', 'parallelogram', 20, 160, 80),
    shape('t', 'triangle', 320, 100, 100),
    { id: 'i', type: 'cylinder', position: { x: 500, y: 20 }, initialWidth: 90, initialHeight: 120, data: {} },
    { id: 'n', type: 'note', position: { x: 700, y: 20 }, data: { label: '<i>kept as text</i>' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'pt', source: 'p', target: 't', targetHandle: 'left' }]);
}
