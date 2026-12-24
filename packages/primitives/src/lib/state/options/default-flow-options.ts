import { computed, inject, signal, type Signal } from '@angular/core';
import { FlowOptions } from '../../contracts';
import { FLOW_DEFAULTS } from '../../tokens';
import type { FlowOptionName, FlowOptionSource, FlowOptionValues, Unregister } from '../../types';
import { injectExtensions } from '../../utils/extensions';
import { notImplemented } from '../../utils/not-implemented';
import { FlowIds } from './flow-ids';
import { optionDefaults } from './option-defaults';

/** Stub of WP-100: inputs, `withDefaults()` and the table of defaults, without the interactivity layer. */
export class DefaultFlowOptions extends FlowOptions {
  private readonly defaults: FlowOptionValues = injectExtensions(FLOW_DEFAULTS).reduce<FlowOptionValues>(
    (outer, nearer) => ({ ...outer, ...nearer }),
    { id: inject(FlowIds).next(), ...optionDefaults },
  );
  private readonly sources = signal<readonly FlowOptionSource[]>([]);
  private readonly signals = new Map<FlowOptionName, Signal<unknown>>();

  override readonly interactive = computed(
    () => this.get('nodesDraggable')() || this.get('nodesConnectable')() || this.get('elementsSelectable')(),
  );

  override get<Name extends FlowOptionName>(name: Name): Signal<FlowOptionValues[Name]> {
    let option = this.signals.get(name) as Signal<FlowOptionValues[Name]> | undefined;
    if (!option) {
      option = computed(() => {
        for (const source of [...this.sources()].reverse()) {
          const value = source[name]?.();
          if (value !== undefined) return value;
        }
        return this.defaults[name];
      });
      this.signals.set(name, option);
    }
    return option;
  }

  override connect(source: FlowOptionSource): Unregister {
    this.sources.update((sources) => [...sources, source]);
    return () => {
      this.sources.update((sources) => sources.filter((other) => other !== source));
    };
  }

  override setInteractivity(): void {
    notImplemented('WP-100');
  }
}
