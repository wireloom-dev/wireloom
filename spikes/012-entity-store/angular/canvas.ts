// The renderer: one component per entity, because an `@for` body is not a reactivity boundary.
import { Component, computed, inject, Injectable, InjectionToken, input } from '@angular/core';
import type { EntityStore } from '../store/model';

export const STORE = new InjectionToken<EntityStore>('spike entity store');

/** Counts template executions per view. */
@Injectable({ providedIn: 'root' })
export class RenderLog {
  readonly counts = new Map<string, number>();

  count(key: string): string {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
    return '';
  }

  /** The views that ran since the last reset. */
  take(): string[] {
    const keys = [...this.counts.keys()].sort();
    this.counts.clear();
    return keys;
  }
}

@Component({
  selector: 'app-node-view',
  template: `{{ log.count('node:' + entity()) }}{{ geometry()?.x }},{{ geometry()?.y }}`,
  host: { '[attr.data-node]': 'entity()' },
})
export class NodeView {
  readonly entity = input.required<string>();
  protected readonly log = inject(RenderLog);
  private readonly store = inject(STORE);
  protected readonly geometry = computed(() => this.store.geometry(this.entity()));
}

@Component({
  selector: 'app-edge-view',
  template: `{{ log.count('edge:' + entity()) }}{{ path() }}`,
  host: { '[attr.data-edge]': 'entity()' },
})
export class EdgeView {
  readonly entity = input.required<string>();
  protected readonly log = inject(RenderLog);
  private readonly store = inject(STORE);
  protected readonly path = computed(() => {
    const e = this.store.endpoints(this.entity());
    return e ? `M${String(e.sx)},${String(e.sy)}L${String(e.tx)},${String(e.ty)}` : '';
  });
}

@Component({
  selector: 'app-canvas',
  imports: [NodeView, EdgeView],
  template: `
    @for (id of store.edgeIds(); track id) {
      <app-edge-view [entity]="id" />
    }
    @for (id of store.nodeIds(); track id) {
      <app-node-view [entity]="id" />
    }
  `,
})
export class Canvas {
  protected readonly store = inject(STORE);
}
