import type { FlowEventHandler, FlowEventMap, FlowEventName, Unregister } from '../types';

/**
 * The event hub: one channel per output, and the channels `transaction` and `transactionFrame`.
 *
 * - **Invariant.** Every output of `wlFlow` is fed from here and from nowhere else, so
 *   `injectFlowEvent()` hears exactly what the application hears. Handlers run in the order they
 *   were added, all of them, also when one throws; its error is reported.
 * - **Updates.** Synchronous: `emit` returns after the last handler. Never call it in a `computed`
 *   or while a template runs.
 * - **Server.** The changesets and `transaction` are emitted there too; what comes from input is not.
 */
export abstract class FlowEvents {
  /**
   * Tells every handler of a channel.
   *
   * @param name - the channel
   * @param payload - what it carries
   */
  abstract emit<Name extends FlowEventName>(name: Name, payload: FlowEventMap[Name]): void;

  /**
   * Adds a handler. The caller ends it; `injectFlowEvent()` does that by itself.
   *
   * @param name - the channel
   * @param handler - receives the payload, outside any reactive context
   */
  abstract on<Name extends FlowEventName>(name: Name, handler: FlowEventHandler<FlowEventMap[Name]>): Unregister;

  /**
   * How many handlers a channel has. The output of a flow is one of them.
   *
   * @param name - the channel
   */
  abstract handlers(name: FlowEventName): number;
}
