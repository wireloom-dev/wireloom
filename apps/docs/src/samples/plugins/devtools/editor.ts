import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Devtools } from '@wireloom/devtools';

@Component({
  selector: 'app-editor-with-devtools',
  imports: [Devtools, Panel, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-right"><wl-devtools /></wl-panel>
    </wire-loom>
  `,
})
export class EditorWithDevtools {
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }]);
  protected readonly edges = signal<Edge[]>([]);
}
