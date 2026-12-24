import { inject } from '@angular/core';
import { FlowOptions } from '../contracts';
import type { FlowOptionName, FlowOptionValues } from '../types';

/**
 * Several options at once, for a gesture that hands them to the kernel with every step.
 *
 * @param names - the options
 * @returns reads them as they are now. It reads their signals, so a gesture calls it untracked.
 */
export function injectOptionReader<Name extends FlowOptionName>(
  ...names: readonly Name[]
): () => Pick<FlowOptionValues, Name> {
  const options = inject(FlowOptions);
  const signals = names.map((name) => [name, options.get(name)] as const);
  return () => {
    const values: Partial<FlowOptionValues> = {};
    for (const [name, option] of signals) values[name] = option();
    // One entry was written for each name.
    return values as Pick<FlowOptionValues, Name>;
  };
}
