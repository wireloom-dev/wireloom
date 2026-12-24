import { Component, signal } from '@angular/core';
import { Wireloom, type Node } from '@wireloom/core';
import { WlPersistence, type SnapshotMigrations } from '@wireloom/plugins/persistence';

/** Each one makes the next version, so a snapshot of version 1 runs through both. */
const migrations: SnapshotMigrations = {
  // Version 2 calls the text of a task `label`.
  1: ({ nodes, ...rest }) => ({
    ...rest,
    nodes: nodes.map((node) => {
      const { title, ...data } = node['data'] as Record<string, unknown>;
      return { ...node, data: { ...data, label: title } };
    }),
  }),
  // Version 3 has no edges of the type `legacy` any more.
  2: ({ edges, ...rest }) => ({ ...rest, edges: edges.filter((edge) => edge['type'] !== 'legacy') }),
};

@Component({
  selector: 'app-versioned-editor',
  imports: [WlPersistence, Wireloom],
  template: `<wire-loom
    wlPersistence="tasks"
    [snapshotVersion]="3"
    [snapshotMigrations]="migrations"
    [(nodes)]="nodes"
  />`,
})
export class VersionedEditor {
  protected readonly migrations = migrations;
  protected readonly nodes = signal<Node[]>([]);
}
