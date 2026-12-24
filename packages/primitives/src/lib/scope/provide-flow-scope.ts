import { DestroyRef, ElementRef, Injector, inject, type Provider, type ProviderToken } from '@angular/core';
import { EDGE_CONTEXT, FLOW_ID, FLOW_INSTANCE, NODE_CONTEXT, NODE_ID } from '../tokens';
import { FLOW_SERVICES } from '../utils/flow-services';
import { flowContracts } from './flow-runtime';
import { FlowScope } from './flow-scope';
import { reportIgnoredExtensions } from './ignored-extensions';

declare const ngDevMode: unknown;

function createScope(): FlowScope {
  const scope = new FlowScope(inject(Injector));
  inject(DestroyRef).onDestroy(() => {
    scope.destroy();
  });
  return scope;
}

/** The scope of the nearest `<wl-flow-provider>` without a flow, or a new one. Either is taken from then on. */
function adoptScope(): FlowScope {
  const element = inject(ElementRef);
  const outer = inject(FlowScope, { skipSelf: true, optional: true });
  if (outer?.claim(element)) {
    if (ngDevMode) reportIgnoredExtensions(outer);
    inject(DestroyRef).onDestroy(() => {
      outer.release();
    });
    return outer;
  }
  const own = createScope();
  // Taken at once, or a flow inside a node of this one would share it.
  own.claim(element);
  return own;
}

/** A flow inside a node of another flow is not inside that node for its own parts. */
const isolation: readonly Provider[] = [
  { provide: NODE_ID, useValue: null },
  { provide: NODE_CONTEXT, useValue: null },
  { provide: EDGE_CONTEXT, useValue: null },
];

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
    ...isolation,
    { provide: FlowScope, useFactory: options.adopt ? adoptScope : createScope },
    ...Object.values(flowContracts).map((contract) => fromScope(contract as ProviderToken<unknown>)),
    fromScope(FLOW_INSTANCE),
    { provide: FLOW_SERVICES, useFactory: () => inject(FlowScope).injector },
    { provide: FLOW_ID, useFactory: () => inject(FlowScope).injector.get(flowContracts.options).get('id') },
  ];
}
