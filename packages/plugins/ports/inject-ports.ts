import { computed } from '@angular/core';
import { injectPortRegistry } from './port-registry';
import type { FlowPorts } from './types';

/**
 * The ports of the flow the caller is inside. It works wherever `injectFlow()` does. As long as the flow has no
 * `wlPorts`, nothing is refused.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * @Component({ selector: 'app-why', template: `{{ ports.refusal()?.message }}` })
 * class Why {
 *   protected readonly ports = injectPorts();
 * }
 * ```
 */
export function injectPorts(): FlowPorts {
  const { rules } = injectPortRegistry();
  return {
    refusal: computed(() => rules()?.refusal() ?? null),
    explain: (connection) => rules()?.explain(connection) ?? null,
  };
}
