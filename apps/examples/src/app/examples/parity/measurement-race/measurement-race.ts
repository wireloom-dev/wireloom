import { Component, ViewEncapsulation, computed, effect, model, signal } from '@angular/core';
import { Panel, Wireloom, injectInternalNodes, type Edge, type Node } from '@wireloom/core';

/** How many nodes of the flow around it are measured, and how many can be connected. */
@Component({
  selector: 'app-measurement-status',
  template: `<span data-testid="measurement-status">{{ measured() }} measured, {{ ready() }} ready</span>`,
})
export class MeasurementStatus {
  private readonly nodes = injectInternalNodes();
  protected readonly measured = computed(
    () => this.nodes().filter(({ measured }) => measured.width && measured.height).length,
  );
  protected readonly ready = computed(() => this.nodes().filter(({ internals }) => internals.handleBounds).length);
}

/**
 * Sets the nodes back to `stale` as soon as they are measured, before the application has seen the
 * measurement: what a slow effect of an application does.
 */
@Component({ selector: 'app-measurement-race-trigger', template: '' })
export class MeasurementRaceTrigger {
  readonly stale = model.required<Node[] | null>();
  readonly nodes = model.required<Node[]>();
  readonly races = model.required<number>();
  private readonly internalNodes = injectInternalNodes();

  constructor() {
    effect(() => {
      const stale = this.stale();
      const measured = this.internalNodes().some(({ id, internals }) => id === 'a' && internals.handleBounds);
      if (!stale || !measured) return;
      this.stale.set(null);
      this.nodes.set(stale.map((node) => ({ ...node })));
      this.races.update((races) => races + 1);
    });
  }
}

/** Port of upstream's `MeasurementRace`: nodes the application replaces at the moment they are measured. */
@Component({
  selector: 'app-measurement-race',
  imports: [MeasurementRaceTrigger, MeasurementStatus, Panel, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [edges]="edges">
      <wl-panel position="top-right" class="race-status">
        <button type="button" (click)="load(false)">Load nodes</button>
        <button type="button" (click)="load(true)">Load nodes with explicit dimensions</button>
        <button type="button" (click)="reset()">Reset measurements</button>
        <button type="button" (click)="toggle()">Toggle hidden</button>
        <span data-testid="measurement-races">{{ races() }}</span>
        <app-measurement-status />
      </wl-panel>
      <app-measurement-race-trigger [(stale)]="stale" [(nodes)]="nodes" [(races)]="races" />
    </wire-loom>
  `,
  encapsulation: ViewEncapsulation.None,
  // The panel lies on the flow, which follows the colour scheme of the system.
  styles: `
    .race-status {
      color: CanvasText;
    }

    .race-status button {
      border: 1px solid;
      background: light-dark(#eee, #333);
      color: light-dark(#111, #eee);
    }
  `,
})
export default class MeasurementRace {
  protected readonly nodes = signal<Node[]>([]);
  protected readonly edges: Edge[] = [{ id: 'a-b', source: 'a', target: 'b' }];
  /** The nodes the race puts back, until it did. */
  protected readonly stale = signal<Node[] | null>(null);
  protected readonly races = signal(0);

  protected load(explicitDimensions: boolean): void {
    const nodes = ['a', 'b'].map((id, index) => ({
      id,
      data: { label: id.toUpperCase() },
      position: { x: 100 + index * 250, y: 100 + index * 150 },
      style: { width: '200px', height: '40px' },
      ...(explicitDimensions ? { width: 200, height: 40 } : {}),
    }));
    this.stale.set(nodes);
    this.nodes.set(nodes);
  }

  protected reset(): void {
    this.nodes.update((nodes) =>
      nodes.map((node) => {
        const next = { ...node };
        delete next.measured;
        return next;
      }),
    );
  }

  protected toggle(): void {
    this.nodes.update((nodes) => nodes.map((node) => ({ ...node, hidden: !node.hidden })));
  }
}
