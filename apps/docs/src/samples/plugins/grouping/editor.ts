import { Component, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, withKeymap, type Edge, type Node } from '@wireloom/core';
import { WlGrouping } from '@wireloom/plugins/grouping';

@Component({
  selector: 'app-editor-with-groups',
  imports: [Panel, WlGrouping, Wireloom],
  // The commands have no keys of their own.
  providers: [provideWireloom(withKeymap({ 'Mod+g': 'group.create', 'Mod+Shift+g': 'group.dissolve' }))],
  template: `
    <wire-loom wlGrouping #grouping="wlGrouping" [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-left">
        <button type="button" [disabled]="!grouping.canCreate()" (click)="grouping.create()">Group</button>
        <button type="button" [disabled]="!grouping.canCollapse()" (click)="grouping.collapse()">Close</button>
        <button type="button" [disabled]="!grouping.canExpand()" (click)="grouping.expand()">Open</button>
      </wl-panel>
    </wire-loom>
  `,
})
export class EditorWithGroups {
  protected readonly nodes = signal<Node[]>([
    { id: 'team', type: 'group', position: { x: 0, y: 0 }, width: 200, height: 180, data: { label: 'Team' } },
    { id: 'a', parentId: 'team', position: { x: 25, y: 20 }, data: { label: 'Ada' } },
    { id: 'b', parentId: 'team', position: { x: 25, y: 110 }, data: { label: 'Bob' } },
    { id: 'c', position: { x: 25, y: 260 }, data: { label: 'Cleo' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', source: 'a', target: 'b' },
    { id: 'b-c', source: 'b', target: 'c' },
  ]);
}
