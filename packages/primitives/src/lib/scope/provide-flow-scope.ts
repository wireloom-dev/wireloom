import { DestroyRef, Injector, inject, type Provider, type ProviderToken } from '@angular/core';
import { FLOW_ID, FLOW_INSTANCE } from '../tokens';
import { flowContracts } from './flow-runtime';
import { FlowScope } from './flow-scope';

function createScope(): FlowScope {
  const scope = new FlowScope(inject(Injector));
  inject(DestroyRef).onDestroy(() => {
    scope.destroy();
  });
  return scope;
}

/** The scope of the nearest `<wl-flow-provider>` without a flow, or a new one. */
function adoptScope(): FlowScope {
  const outer = inject(FlowScope, { skipSelf: true, optional: true });
  if (!outer?.claim()) return createScope();
  inject(DestroyRef).onDestroy(() => {
    outer.release();
  });
  return outer;
}

/**
 * The services of a flow, for the element that owns it. Every contract is injectable from there on
 * down.
 *
 * @param options - `adopt` for a flow, which may use the services of a provider around it
 */
export function provideFlowScope(options: { readonly adopt: boolean }): Provider[] {
  const fromScope = <T>(token: ProviderToken<T>): Provider => ({
    provide: token,
    useFactory: () => inject(FlowScope).injector.get(token),
  });
  return [
    { provide: FlowScope, useFactory: options.adopt ? adoptScope : createScope },
    ...Object.values(flowContracts).map((contract) => fromScope(contract as ProviderToken<unknown>)),
    fromScope(FLOW_INSTANCE),
    { provide: FLOW_ID, useFactory: () => inject(FlowScope).injector.get(flowContracts.options).get('id') },
  ];
}
