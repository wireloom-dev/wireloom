import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  Directive,
  Injectable,
  Injector,
  TemplateRef,
  computed,
  inject,
  input,
  signal,
  type OnChanges,
  type Signal,
} from '@angular/core';

/** The layers of a flow that portal content can be rendered in. */
export type PortalTarget = 'viewport-back' | 'viewport-front' | 'edge-labels' | 'root';

/** One registered template and the injector of the place that declares it. */
export interface PortalEntry {
  readonly template: TemplateRef<unknown>;
  readonly injector: Injector;
}

interface Layer {
  readonly set: Set<PortalEntry>;
  readonly version: ReturnType<typeof signal<number>>;
  readonly entries: Signal<readonly PortalEntry[]>;
}

/**
 * The templates of one flow, by target, in registration order. Append only: an entry is never
 * sorted or moved, which keeps the order of views the same on the server and on the client.
 */
@Injectable()
export class PortalRegistry {
  private readonly layers = new Map<PortalTarget, Layer>();

  /** The entries of a target, oldest registration first. */
  entries(target: PortalTarget): Signal<readonly PortalEntry[]> {
    return this.layer(target).entries;
  }

  /** Appends an entry and returns the function that removes it. */
  add(target: PortalTarget, entry: PortalEntry): () => void {
    const { set, version } = this.layer(target);
    set.add(entry);
    version.update((v) => v + 1);
    return () => {
      set.delete(entry);
      version.update((v) => v + 1);
    };
  }

  private layer(target: PortalTarget): Layer {
    let layer = this.layers.get(target);
    if (!layer) {
      const set = new Set<PortalEntry>();
      const version = signal(0);
      // One copy per refresh of the outlet, not one per registration: 1k labels stay linear.
      const entries = computed(() => (version(), [...set]));
      layer = { set, version, entries };
      this.layers.set(target, layer);
    }
    return layer;
  }
}

/** `*wlPortal="target"`: registers its template instead of rendering it in place. */
@Directive({ selector: '[wlPortal]' })
export class Portal implements OnChanges {
  readonly wlPortal = input.required<PortalTarget>();

  private readonly registry = inject(PortalRegistry);
  private readonly entry: PortalEntry = { template: inject(TemplateRef), injector: inject(Injector) };
  private remove: (() => void) | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.remove?.());
  }

  ngOnChanges(): void {
    this.remove?.();
    this.remove = this.registry.add(this.wlPortal(), this.entry);
  }
}

/** Stamps the templates of one target inside its host, which is the layer element. */
@Component({
  selector: 'div[wlPortalOutlet]',
  imports: [NgTemplateOutlet],
  template: `@for (entry of entries(); track entry) {
    <ng-container *ngTemplateOutlet="entry.template; injector: entry.injector" />
  }`,
})
export class PortalOutlet {
  readonly wlPortalOutlet = input.required<PortalTarget>();

  private readonly registry = inject(PortalRegistry);
  protected readonly entries = computed(() => this.registry.entries(this.wlPortalOutlet())());
}
