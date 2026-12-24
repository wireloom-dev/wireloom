import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import {
  WlPersistence,
  indexedDbAdapter,
  localStorageAdapter,
  type SnapshotMigrations,
  type StorageAdapter,
} from '@wireloom/plugins/persistence';
import { SessionAdapter } from '../session-adapter';

type Place = 'local' | 'database' | 'session';

/**
 * A diagram that is still there after a reload. Move a node, wait a second and load the page again. Each of the three
 * places has a diagram of its own.
 */
@Component({
  selector: 'app-persistence-autosave',
  imports: [Background, Panel, WlPersistence, Wireloom],
  template: `<div class="saved-flow">
    <wire-loom
      #persistence="wlPersistence"
      wlPersistence="wireloom-example"
      [storageAdapter]="adapter()"
      [snapshotVersion]="2"
      [snapshotMigrations]="migrations"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left">
        <label>
          Store in
          <select #place (change)="choose(place.value)">
            <option value="local">localStorage</option>
            <option value="database">IndexedDB</option>
            <option value="session">a storage of your own</option>
          </select>
        </label>
        <button type="button" (click)="add()">Add a node</button>
        <button type="button" (click)="persistence.save()">Save now</button>
        <button type="button" (click)="persistence.restore()">Back to the saved one</button>
        <button type="button" (click)="persistence.remove()">Forget it</button>
        <output>
          @if (persistence.error(); as error) {
            {{ error.message }}
          } @else if (persistence.loading()) {
            Loading …
          } @else {
            {{ persistence.unsaved() ? 'Not saved yet' : 'Saved' }}
          }
        </output>
      </wl-panel>
    </wire-loom>
  </div>`,
  styleUrl: './persistence-autosave.css',
  encapsulation: ViewEncapsulation.None,
})
export default class PersistenceAutosave {
  private readonly adapters: Record<Place, StorageAdapter> = {
    local: localStorageAdapter(),
    database: indexedDbAdapter('wireloom-examples'),
    session: new SessionAdapter(),
  };
  private readonly place = signal<Place>('local');

  protected readonly adapter = computed(() => this.adapters[this.place()]);
  protected readonly nodes = signal<Node[]>([
    { id: 'idea', position: { x: 80, y: 160 }, data: { label: 'Idea' } },
    { id: 'plan', position: { x: 320, y: 260 }, data: { label: 'Plan' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'idea-plan', source: 'idea', target: 'plan' }]);

  /** In version 1 the text of a node was called `title`. */
  protected readonly migrations: SnapshotMigrations = {
    1: ({ nodes, ...rest }) => ({
      ...rest,
      nodes: nodes.map((node) => {
        const { title, ...data } = node['data'] as Record<string, unknown>;
        return { ...node, data: { ...data, label: title } };
      }),
    }),
  };

  protected choose(place: string): void {
    this.place.set(place as Place);
  }

  protected add(): void {
    this.nodes.update((nodes) => [
      ...nodes,
      {
        id: crypto.randomUUID(),
        position: { x: 80 + nodes.length * 40, y: 160 + nodes.length * 60 },
        data: { label: `Step ${String(nodes.length + 1)}` },
      },
    ]);
  }
}
