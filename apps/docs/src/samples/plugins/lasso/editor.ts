import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlFreehand, WlLasso, freehandNodeTypes } from '@wireloom/plugins/lasso';

/** A lasso beside the marquee, and a pen that is taken up with a button. */
@Component({
  selector: 'app-editor',
  imports: [WlFreehand, WlLasso, Wireloom],
  template: `
    <button type="button" [attr.aria-pressed]="drawing()" (click)="drawing.set(!drawing())">Pen</button>
    <wire-loom
      wlLasso
      lassoMode="complement"
      [wlFreehand]="drawing()"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    />
  `,
})
export class Editor {
  protected readonly nodeTypes = freehandNodeTypes;
  protected readonly drawing = signal(false);
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }]);
  protected readonly edges = signal<Edge[]>([]);
}
