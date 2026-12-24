import { Component, signal } from '@angular/core';
import {
  Wireloom,
  provideWireloom,
  withChangeInterceptors,
  withGuards,
  type ChangeInterceptor,
  type Edge,
  type Node,
} from '@wireloom/core';

/** Sees every transaction before the application does; here, no node goes left of or above the origin. */
const stayOnBoard: ChangeInterceptor = (changes, next) => {
  next({
    ...changes,
    nodeChanges: changes.nodeChanges.map((change) =>
      change.type === 'position' && change.position
        ? { ...change, position: { x: Math.max(0, change.position.x), y: Math.max(0, change.position.y) } }
        : change,
    ),
  });
};

@Component({
  selector: 'app-guarded-editor',
  imports: [Wireloom],
  providers: [
    provideWireloom(
      withGuards({
        canConnect: ({ source, target }) => source !== target,
        beforeDelete: ({ nodes }) => nodes.every((node) => node.id !== 'start'),
      }),
      withChangeInterceptors(stayOnBoard),
    ),
  ],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />`,
})
export class GuardedEditor {
  protected readonly nodes = signal<Node[]>([{ id: 'start', position: { x: 40, y: 40 }, data: { label: 'Start' } }]);
  protected readonly edges = signal<Edge[]>([]);
}
