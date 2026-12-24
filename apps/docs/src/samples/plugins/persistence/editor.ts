import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlPersistence, injectPersistence } from '@wireloom/plugins/persistence';

@Component({
  selector: 'app-save-state',
  template: `
    @if (persistence.error(); as error) {
      <strong role="alert">Not saved: {{ error.message }}</strong>
    } @else {
      {{ persistence.unsaved() ? 'Saving …' : 'Saved' }}
    }
  `,
})
export class SaveState {
  protected readonly persistence = injectPersistence();
}

@Component({
  selector: 'app-saved-editor',
  imports: [Panel, SaveState, WlPersistence, Wireloom],
  template: `
    <wire-loom wlPersistence="my-diagram" [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-left"><app-save-state /></wl-panel>
    </wire-loom>
  `,
})
export class SavedEditor {
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'Move me' } }]);
  protected readonly edges = signal<Edge[]>([]);
}
