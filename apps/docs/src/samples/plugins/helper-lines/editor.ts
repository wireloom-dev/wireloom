import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlHelperLines } from '@wireloom/plugins/helper-lines';

@Component({
  selector: 'app-tidy-editor',
  imports: [WlHelperLines, Wireloom],
  template: `
    <wire-loom
      wlHelperLines
      [helperLinesTolerance]="8"
      [(nodes)]="nodes"
      [(edges)]="edges"
    />
  `,
  styles: `
    wire-loom {
      --wl-helper-lines-color: #0a7;
    }
  `,
})
export class TidyEditor {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Drag me' } },
    { id: 'b', position: { x: 210, y: 120 }, data: { label: 'Near me' } },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
