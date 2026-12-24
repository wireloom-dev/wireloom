import { computed, signal, type Signal, type WritableSignal } from '@angular/core';
import { PortalRegistry, type PortalEntry } from '../contracts';
import type { PortalTarget, Unregister } from '../types';

interface Layer {
  readonly added: Set<PortalEntry>;
  /** Counts the changes to `added`. */
  readonly version: WritableSignal<number>;
  readonly entries: Signal<readonly PortalEntry[]>;
}

/**
 * The portals of one flow, by layer. It only appends and never sorts: hydration matches the views of
 * a layer by position, so server and browser have to arrive at the same order (ADR-0020).
 */
export class DefaultPortalRegistry extends PortalRegistry {
  private readonly layers = new Map<PortalTarget, Layer>();

  override entries(target: PortalTarget): Signal<readonly PortalEntry[]> {
    return this.layer(target).entries;
  }

  override add(target: PortalTarget, entry: PortalEntry): Unregister {
    const { added, version } = this.layer(target);
    added.add(entry);
    version.update((count) => count + 1);
    return () => {
      if (added.delete(entry)) version.update((count) => count + 1);
    };
  }

  private layer(target: PortalTarget): Layer {
    let layer = this.layers.get(target);
    if (!layer) {
      const added = new Set<PortalEntry>();
      const version = signal(0);
      // The list is copied when the outlet reads it and not for each registration, so 1k labels
      // that register in one pass cost one copy.
      const entries = computed(() => {
        version();
        return [...added];
      });
      layer = { added, version, entries };
      this.layers.set(target, layer);
    }
    return layer;
  }
}
