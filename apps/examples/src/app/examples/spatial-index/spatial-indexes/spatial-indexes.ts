import { NgComponentOutlet } from '@angular/common';
import { Component, Injector, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { provideWireloom, withSpatialIndex, type SpatialIndexFactory } from '@wireloom/core';
import { dynamicRTree, hierarchicalGrid, packedRTree } from '@wireloom/plugins/spatial-index';
import { RegionsFlow } from './regions-flow';

const factories: Readonly<Record<string, SpatialIndexFactory | undefined>> = {
  default: undefined,
  'packed R-tree': packedRTree,
  'dynamic R-tree': dynamicRTree,
  'hierarchical grid': hierarchicalGrid,
};

/**
 * Choose an index to load the whole graph. The flow is the same with each and shows the same: only the providers
 * around it are different.
 */
@Component({
  selector: 'app-spatial-indexes',
  imports: [NgComponentOutlet],
  template: `
    <div class="spatial-indexes">
      <div class="choice" role="group" aria-label="Spatial index">
        @for (name of names; track name) {
          <button type="button" [attr.aria-pressed]="chosen() === name" (click)="chosen.set(name)">{{ name }}</button>
        }
      </div>
      <ng-container *ngComponentOutlet="flow; injector: injector(); inputs: inputs()" />
    </div>
  `,
  styleUrl: './spatial-indexes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class SpatialIndexes {
  private readonly parent = inject(Injector);

  protected readonly flow = RegionsFlow;
  protected readonly names = Object.keys(factories);
  protected readonly chosen = signal('');
  protected readonly inputs = computed(() => ({ isWhole: this.chosen() !== '' }));
  /** Another injector makes another flow, because an index is chosen once for the life of a flow. */
  protected readonly injector = computed(() => {
    const factory = factories[this.chosen()];
    return Injector.create({
      parent: this.parent,
      providers: factory ? [provideWireloom(withSpatialIndex(factory))] : [],
    });
  });
}
