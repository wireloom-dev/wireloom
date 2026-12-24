import { Component, inject, resource, signal } from '@angular/core';
import { CollabPresence, WlCollab } from '@wireloom/collab';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { DiagramConnection } from './connection';

@Component({
  selector: 'app-shared-editor',
  imports: [CollabPresence, WlCollab, Wireloom],
  template: `
    <wire-loom
      [wlCollab]="loaded.value()"
      [collabAwareness]="connection.awareness"
      [collabUser]="{ name: 'Ada', color: '#c2410c' }"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-collab-presence />
    </wire-loom>
  `,
})
export class SharedEditor {
  protected readonly connection = inject(DiagramConnection);
  /** `undefined` until the provider has loaded what is there. Until then the flow is alone. */
  protected readonly loaded = resource({ loader: () => this.connection.load() });

  /** What a new document begins with. */
  protected readonly nodes = signal<Node[]>([{ id: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } }]);
  protected readonly edges = signal<Edge[]>([]);
}
