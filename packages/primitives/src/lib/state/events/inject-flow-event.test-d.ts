// Every output of a flow is a channel with the same payload. Checked by `pnpm typecheck`; nothing here runs.
import type { OutputEmitterRef } from '@angular/core';
import type { WlFlow } from '../../flow';
import type { FlowEventMap, FlowEventName, FlowOutputMap, FlowOutputName } from '../../types';
import { injectFlowEvent } from './index';

type OutputNames<Flow> = {
  [Name in keyof Flow]: Flow[Name] extends { emit: unknown; subscribe: unknown } ? Name : never;
}[keyof Flow];
type PayloadOf<Output> = Output extends OutputEmitterRef<infer Payload> ? Payload : never;
type WithPayload = Exclude<FlowOutputName, 'nodesInitialized'>;

describe('the channels', () => {
  it('are the outputs of wlFlow, with their payloads', () => {
    expectTypeOf<{ [Name in WithPayload]: PayloadOf<WlFlow[Name]> }>().toEqualTypeOf<
      Pick<FlowOutputMap, WithPayload>
    >();
    expectTypeOf<PayloadOf<WlFlow['nodesInitialized']>>().toBeVoid();
    // The others hand out state after a change; `[(viewport)]` is one of them.
    expectTypeOf<Exclude<OutputNames<WlFlow>, FlowOutputName>>().toEqualTypeOf<
      'viewportChange' | 'nodesOfChange' | 'edgesOfChange'
    >();
    expectTypeOf<Exclude<FlowEventName, FlowOutputName>>().toEqualTypeOf<'transaction' | 'transactionFrame'>();
  });

  it('give a handler their payload', () => {
    injectFlowEvent('transaction', (event) => expectTypeOf(event).toEqualTypeOf<FlowEventMap['transaction']>());
    // @ts-expect-error -- there is no such channel
    injectFlowEvent('onNodeClick', () => undefined);
  });
});
