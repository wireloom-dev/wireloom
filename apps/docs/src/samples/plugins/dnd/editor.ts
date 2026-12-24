import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlDropZone, WlNodeSource, type NodeSourceItem } from '@wireloom/plugins/dnd';

@Component({
  selector: 'app-editor-with-palette',
  imports: [WlDropZone, WlNodeSource, Wireloom],
  template: `
    <aside aria-label="Palette">
      <button type="button" wlNodeSource="input">Input</button>
      <button type="button" [wlNodeSource]="review" [nodeSourcePreview]="preview">Review</button>
    </aside>

    <ng-template #preview let-item let-over="over">
      <div class="preview" [class.preview-over]="over">{{ item.data.label }}</div>
    </ng-template>

    <wire-loom wlDropZone [dropZoneTypes]="types" [(nodes)]="nodes" [(edges)]="edges" />
  `,
})
export class EditorWithPalette {
  protected readonly review: NodeSourceItem = { type: 'default', data: { label: 'Review' } };
  /** What may be added, by the pointer, the keyboard and an agent alike. */
  protected readonly types = ['input', 'default'];
  protected readonly nodes = signal<Node[]>([]);
  protected readonly edges = signal<Edge[]>([]);
}
