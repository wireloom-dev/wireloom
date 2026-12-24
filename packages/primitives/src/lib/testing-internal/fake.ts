import type { AbstractType, Provider } from '@angular/core';

/**
 * A fake of a contract with only the members a test needs. Using another one fails the test and
 * names it.
 *
 * @example
 * ```ts
 * const options = fake(FlowOptions, { interactive: signal(true) });
 * ```
 */
export function fake<Contract extends object>(
  contract: AbstractType<Contract>,
  members: Partial<Contract> = {},
): Contract {
  return new Proxy(members, {
    get(target, name): unknown {
      if (name in target) return Reflect.get(target, name);
      // The injector and promises look for these on every object they get.
      if (typeof name === 'symbol' || ['name', 'ngOnDestroy', 'then'].includes(name)) return undefined;
      throw new Error(`The fake of ${contract.name} has no "${name}".`);
    },
  }) as Contract;
}

/** Provides a fake, for `FLOW_OVERRIDES` or {@link createFlowInjector}. */
export function provideFake<Contract extends object>(
  contract: AbstractType<Contract>,
  members: Partial<Contract> = {},
): Provider {
  return { provide: contract, useValue: fake(contract, members) };
}
