import {
  injectFlow,
  injectFlowEvent,
  injectFlowRuntime,
  provideFlowBehavior,
  type FlowDocument,
  type WireloomFeature,
} from '@wireloom/core';

/** Saves the document half a second after the last change, for every flow below the providers it is in. */
export function withAutosave(save: (document: FlowDocument) => void): WireloomFeature {
  return {
    providers: [
      // Runs once for each flow, in its injection context.
      provideFlowBehavior(() => {
        const flow = injectFlow();
        const { clock } = injectFlowRuntime();
        let stop: (() => void) | undefined;
        injectFlowEvent('transaction', () => {
          stop?.();
          stop = clock.timeout(() => {
            save(flow.toObject());
          }, 500);
        });
      }),
    ],
  };
}
