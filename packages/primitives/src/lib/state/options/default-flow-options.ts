import { computed, inject, linkedSignal, signal, type Signal, type WritableSignal } from '@angular/core';
import { FlowOptions } from '../../contracts';
import { FLOW_DEFAULTS } from '../../tokens';
import type { FlowOptionName, FlowOptionSource, FlowOptionValues, InteractivityOption, Unregister } from '../../types';
import { injectExtensions } from '../../utils/extensions';
import { FlowIds } from './flow-ids';
import { optionDefaults } from './option-defaults';

const interactivityOptions: readonly InteractivityOption[] = [
  'nodesDraggable',
  'nodesConnectable',
  'elementsSelectable',
];

/** Inputs, then `withDefaults()`, then the table of defaults; above the inputs what `setInteractivity` wrote. */
export class DefaultFlowOptions extends FlowOptions {
  private readonly defaults: FlowOptionValues = injectExtensions(FLOW_DEFAULTS).reduce<FlowOptionValues>(
    (outer, nearer) => ({ ...outer, ...nearer }),
    { id: inject(FlowIds).next(), ...optionDefaults },
  );
  private readonly sources = signal<readonly FlowOptionSource[]>([]);
  private readonly signals = new Map<FlowOptionName, Signal<unknown>>();
  /** Follows the input and can be written; a change of the input takes back what was written. */
  private readonly interactivity = new Map<InteractivityOption, WritableSignal<boolean>>();

  constructor() {
    super();
    for (const name of interactivityOptions) {
      const option = linkedSignal<boolean | undefined, boolean>({
        source: this.input(name),
        computation: (value) => value ?? this.defaults[name],
      });
      this.interactivity.set(name, option);
      this.signals.set(name, option.asReadonly());
    }
  }

  override readonly interactive = computed(() => interactivityOptions.some((name) => this.get(name)()));

  override get<Name extends FlowOptionName>(name: Name): Signal<FlowOptionValues[Name]> {
    let option = this.signals.get(name) as Signal<FlowOptionValues[Name]> | undefined;
    if (!option) {
      const input = this.input(name);
      option = computed(() => {
        const value = input();
        // `null` is a value: it switches a key off.
        return value === undefined ? this.defaults[name] : value;
      });
      this.signals.set(name, option);
    }
    return option;
  }

  override connect(source: FlowOptionSource): Unregister {
    this.sources.update((sources) => [...sources, source]);
    return () => {
      this.sources.update((sources) => sources.filter((other) => other !== source));
      // The next flow in a provider does not start locked.
      for (const [name, option] of this.interactivity) option.set(this.input(name)() ?? this.defaults[name]);
    };
  }

  override setInteractivity(options: Partial<Readonly<Record<InteractivityOption, boolean>>>): void {
    for (const [name, option] of this.interactivity) {
      const value = options[name];
      if (value !== undefined) option.set(value);
    }
  }

  /** The value of the inputs, without the defaults. */
  private input<Name extends FlowOptionName>(name: Name): Signal<FlowOptionValues[Name] | undefined> {
    return computed(() => {
      const sources = this.sources();
      for (let index = sources.length - 1; index >= 0; index -= 1) {
        const value = sources[index]?.[name]?.();
        if (value !== undefined) return value;
      }
      return undefined;
    });
  }
}
