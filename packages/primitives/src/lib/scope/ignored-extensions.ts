import { InjectionToken, inject } from '@angular/core';
import { FlowDiagnostics } from '../contracts';
import * as tokens from '../tokens';
import type { FlowScope } from './flow-scope';

/** Read by the nodes and edges themselves, which are below the element of the flow, or set by the library on it. */
const reached: ReadonlySet<unknown> = new Set([
  tokens.NODE_BEHAVIORS,
  tokens.EDGE_BEHAVIORS,
  tokens.EDGE_CONTEXT,
  tokens.FLOW_ID,
  tokens.FLOW_INSTANCE,
  tokens.NODE_CONTEXT,
  tokens.NODE_ID,
]);

/**
 * Development only. The services of a flow inside `<wl-flow-provider>` are made by the provider, so they do not
 * see what a component or a directive on the element of the flow provides. Runs in the injection context of that
 * element.
 */
export function reportIgnoredExtensions({ injector }: FlowScope): void {
  for (const token of Object.values(tokens)) {
    if (!(token instanceof InjectionToken) || reached.has(token)) continue;
    const own: unknown = inject<unknown>(token, { optional: true });
    if (own === null || own === inject<unknown>(token, { optional: true, skipSelf: true })) continue;
    const name = String(token).replace('InjectionToken wireloom ', '');
    injector
      .get(FlowDiagnostics)
      .report(
        'ignored-extension',
        `A directive or component on the element of the flow provides ${name}, and the flow does not see it, because <wl-flow-provider> around it made the services. Put the directive or the provider on <wl-flow-provider>.`,
      );
  }
}
